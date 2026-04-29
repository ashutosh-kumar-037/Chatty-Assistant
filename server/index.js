import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { createPost } from "./mcp.tool.js";
import { z } from "zod";
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Get the directory name in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from parent directory (root of project)
dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Verify API connection
(async () => {
  if (process.env.GEMINI_API_KEY) {
    console.log("✅ Gemini API Key loaded");
    console.log("✅ Gemini API initialized successfully");
  } else {
    console.error("❌ GEMINI_API_KEY not found in .env file");
  }
})();

const server = new McpServer({
  name: "example-server",
  version: "1.0.0",
});

const app = express();
app.use(cors());
// ❌ IMPORTANT: yaha global express.json() NAHI lagana
// app.use(express.json());

// debug logging - add temporarily
// --- DEBUG: detect any middleware that consumes request data early ---
app.use((req, res, next) => {
  let sawData = false;
  req.on("data", () => {
    sawData = true;
    console.log(">>> DEBUG: request data event fired for", req.url);
  });
  req.on("end", () => {
    if (sawData) console.log(">>> DEBUG: request stream ended for", req.url);
  });
  next();
});


// Simple in-memory user store + JWT secret (future use)
const users = [];
const JWT_SECRET = process.env.JWT_SECRET || "my_super_secret_key_12345";

// Middleware to check JWT (agar baad me use karna ho to)
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: "No token" });
  try {
    req.user = jwt.verify(auth.split(" ")[1], JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
}

// Define tools for Gemini
const tools = [
  {
    functionDeclarations: [
      {
        name: "get_current_time",
        description: "Get the current local time",
        parameters: {
          type: "OBJECT",
          properties: {},
        },
      },
      {
        name: "open_website",
        description: "Open a website in the browser",
        parameters: {
          type: "OBJECT",
          properties: {
            url: { type: "STRING", description: "The full URL of the website to open" },
            site_name: { type: "STRING", description: "The name of the site being opened" }
          },
          required: ["url", "site_name"]
        },
      },
      {
        name: "create_twitter_post",
        description: "Post a message to X (formerly Twitter)",
        parameters: {
          type: "OBJECT",
          properties: {
            status: { type: "STRING", description: "The content of the tweet" }
          },
          required: ["status"]
        },
      }
    ]
  }
];

// Tool implementations
const toolHandlers = {
  get_current_time: () => {
    return JSON.stringify({ time: new Date().toLocaleTimeString() });
  },
  open_website: (args) => {
    // Note: In a real agent, this might be handled by the client
    // For now, we return a instruction that the client can understand
    return JSON.stringify({ action: "open_url", url: args.url, message: `Opening ${args.site_name}...` });
  },
  create_twitter_post: async (args) => {
    try {
      const result = await createPost(args.status);
      return JSON.stringify({ result: result.content[0].text });
    } catch (error) {
      return JSON.stringify({ error: "Failed to post to Twitter" });
    }
  }
};

app.post("/chat", express.json(), async (req, res) => {
  const userMessage = req.body.message;
  const requestedModel = req.body.model || "gemini-flash-latest";
  const interactionMode = req.body.interactionMode || "text"; // 🔥 Get mode from client
  console.log(`🤖 Chat request for model: ${requestedModel} (Mode: ${interactionMode})`);

  try {
    const model = genAI.getGenerativeModel({
      model: requestedModel,
      tools: tools,
    });

    // Dynamic Role Play Instruction based on mode
    const voiceInstruction = interactionMode === "voice"
      ? "IMPORTANT: Provide EXTREMELY SHORT answers (1-2 sentences maximum). Be very brief."
      : "You can provide detailed answers with Markdown formatting.";

    const chat = model.startChat({
      history: [
        {
          role: "user",
          parts: [{ text: `You are 'Chatty', a smart and helpful AI assistant from India. Speak in a natural, polite Indian-English style. ${voiceInstruction} You have tools available to help the user. Namaste!` }],
        },
        {
          role: "model",
          parts: [{ text: "Namaste! I am Chatty, your personal assistant. I'm here to help you. What can I do for you today?" }],
        },
      ],
    });

    const result = await chat.sendMessage(userMessage);
    const response = result.response;

    let content = "";
    let action = null;
    const calls = response.functionCalls();

    if (calls && calls.length > 0) {
      console.log("🛠️ AI calling tool:", calls);

      const toolResponses = [];
      for (const call of calls) {
        const handler = toolHandlers[call.name];
        if (handler) {
          const toolResult = await handler(call.args);

          // Check for action
          try {
            const parsedResult = JSON.parse(toolResult);
            if (parsedResult.action) {
              action = parsedResult;
            }
          } catch (e) { }

          toolResponses.push({
            functionResponse: {
              name: call.name,
              response: { content: toolResult }
            }
          });
        }
      }

      // Send tool results back
      const secondResult = await chat.sendMessage(toolResponses);
      content = secondResult.response.text();
    } else {
      content = response.text();
    }

    res.json({ reply: content, action: action });
  } catch (e) {
    console.error("AI Error Detailed:", e);
    res.json({ reply: "I'm sorry, I'm having some trouble with my brain right now. Can we try again?" });
  }
});


// MCP TOOLS
server.tool(
  "addTwoNumbers",
  "Add two numbers",
  {
    a: z.number(),
    b: z.number(),
  },
  async (arg) => {
    const { a, b } = arg;
    return {
      content: [
        {
          type: "text",
          text: `The sum of ${a} and ${b} is ${a + b}`,
        },
      ],
    };
  }
);

server.tool(
  "createPost",
  "Create a post on X formally known as Twitter",
  {
    status: z.string(),
  },
  async (arg) => {
    const { status } = arg;
    return createPost(status);
  }
);

// to support multiple simultaneous connections we have a lookup object from
// sessionId to transport
const transports = {};

// SSE endpoint
app.get("/sse", async (req, res) => {
  // Force allow CORS for SSE while debugging
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }

  const transport = new SSEServerTransport("/messages", res);
  transports[transport.sessionId] = transport;

  res.on("close", () => {
    delete transports[transport.sessionId];
  });

  await server.connect(transport);
});

// Use express.raw for the /messages route so the MCP transport can read the raw body stream
app.post("/messages", async (req, res) => {
  try {
    const sessionId = req.query.sessionId;
    const transport = transports[sessionId];

    console.log(">>> /messages incoming for sessionId:", sessionId);
    console.log("    headers:", req.headers);
    // show whether Node thinks the req is readable
    try {
      // req.readable may be boolean or function in older Node versions
      const readableFlag = typeof req.readable === "function" ? req.readable() : req.readable;
      console.log("    req.readable:", readableFlag);
    } catch (e) {
      console.log("    req.readable: (error reading)", e.message);
    }

    if (!transport) {
      console.warn("No transport found for sessionId:", sessionId);
      return res.status(400).send("No transport found for sessionId");
    }

    console.log(">>> handing off raw req to transport.handlePostMessage()");
    await transport.handlePostMessage(req, res);
    console.log(">>> transport.handlePostMessage finished");
  } catch (err) {
    console.error("/messages handler error:", err && err.message ? err.message : err);
    try {
      res.status(500).send("Internal server error");
    } catch (_) { }
  }
});


const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
