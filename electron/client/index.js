import { config } from "dotenv";
import readline from "readline/promises";
import { GoogleGenerativeAI } from "@google/generative-ai";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";

// Point to the server's .env file
config({ path: path.join(__dirname, "../../server/.env") });

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// MCP client setup
const mcpClient = new Client({
  name: "example-client",
  version: "1.0.0",
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

let chatSession = null;
let tools = [];

// Main startup function
async function main() {
  try {
    console.log("🚀 Starting Gemini CLI client...");

    const sseUrl = new URL("http://127.0.0.1:5001/sse");
    const transport = new SSEClientTransport(sseUrl);

    console.log("⏳ Connecting to MCP server at", sseUrl.href);
    await mcpClient.connect(transport);
    console.log("✅ Connected to MCP server");

    const listResp = await mcpClient.listTools();
    const rawTools = Array.isArray(listResp) ? listResp : listResp?.tools ?? [];

    // transform MCP tools to Gemini format
    tools = [
      {
        functionDeclarations: rawTools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          parameters: {
            type: "OBJECT",
            properties: tool.inputSchema?.properties || {},
            required: tool.inputSchema?.required || [],
          },
        })),
      },
    ];

    console.log("🛠 Tools loaded:", rawTools.map((t) => t.name));

    const model = genAI.getGenerativeModel({
      model: "gemini-flash-latest",
      tools: tools,
    });

    chatSession = model.startChat({
      history: [
        {
          role: "user",
          parts: [{ text: "You are 'Chatty', a smart and helpful AI assistant from India. Speak in a natural, polite Indian-English style. Use Markdown formatting (bold, lists, etc.) to make your responses readable. You have tools available to help the user. Namaste!" }],
        },
        {
          role: "model",
          parts: [{ text: "Namaste! I am Chatty, your personal Indian assistant. I'm here to help you. What can I do for you today?" }],
        },
      ],
    });

    await chatLoop();

  } catch (err) {
    console.error("❌ Startup failed:", err.message);
    process.exit(1);
  }
}

async function chatLoop() {
  const question = await rl.question("You: ");
  if (!question) {
    console.log("Exiting chat. Bye 👋");
    process.exit(0);
  }

  try {
    let result = await chatSession.sendMessage(question);
    let response = result.response;

    // Handle function calls
    while (response.functionCalls()?.length > 0) {
      const calls = response.functionCalls();
      console.log("🛠️ AI calling tools:", calls.map(c => c.name));

      const toolResponses = [];
      for (const call of calls) {
        try {
          const toolResult = await mcpClient.callTool({
            name: call.name,
            arguments: call.args,
          });
          const resultText = toolResult?.content?.[0]?.text ?? JSON.stringify(toolResult);

          toolResponses.push({
            functionResponse: {
              name: call.name,
              response: { content: resultText }
            }
          });
        } catch (e) {
          toolResponses.push({
            functionResponse: {
              name: call.name,
              response: { content: "Error: " + e.message }
            }
          });
        }
      }

      // Send results back to continue the conversation
      result = await chatSession.sendMessage(toolResponses);
      response = result.response;
    }

    console.log(`AI: ${response.text()}`);
    await chatLoop();

  } catch (e) {
    console.error("\n❌ AI Error:", e.message);
    if (e.message.includes("429")) {
      console.error("Quota exceeded. Please try again in a minute.");
    }
    await chatLoop();
  }
}

main();
