import { config } from "dotenv";
config();

import { TwitterApi } from "twitter-api-v2";

let client = null;

// Initialize Twitter client only if credentials are available
if (
  process.env.TWITTER_API_KEY &&
  process.env.TWITTER_API_SECRET &&
  process.env.TWITTER_ACCESS_TOKEN &&
  process.env.TWITTER_ACCESS_TOKEN_SECRET
) {
  try {
    client = new TwitterApi({
      appKey: process.env.TWITTER_API_KEY,
      appSecret: process.env.TWITTER_API_SECRET,
      accessToken: process.env.TWITTER_ACCESS_TOKEN,
      accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET,
    });
    console.log("✅ Twitter API initialized successfully");
  } catch (error) {
    console.warn("⚠️ Twitter API initialization failed:", error.message);
  }
} else {
  console.warn(
    "⚠️ Twitter API credentials not found. Twitter posting feature will be disabled."
  );
}

export async function createPost(status) {
  if (!client) {
    return {
      content: [
        {
          type: "text",
          text: `Note: Twitter integration is not configured. To enable, add Twitter API credentials to .env file. Your message would be: "${status}"`,
        },
      ],
    };
  }

  try {
    const tweet = await client.v2.tweet({ text: status });
    return {
      content: [
        {
          type: "text",
          text: `✅ Tweeted: ${tweet.data.text}`,
        },
      ],
    };
  } catch (error) {
    console.error("Twitter error:", error);
    return {
      content: [
        {
          type: "text",
          text: `Error posting tweet: ${error.message}`,
        },
      ],
    };
  }
}

