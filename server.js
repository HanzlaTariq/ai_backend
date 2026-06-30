const express = require("express");
const cors = require("cors");
const axios = require("axios");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;

// ---------- Individual AI callers ----------

async function callGemini(prompt) {
  try {
    const res = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        contents: [{ parts: [{ text: prompt }] }],
      }
    );
    return res.data.candidates[0].content.parts[0].text;
  } catch (err) {
    console.error("Gemini error:", err.response?.data || err.message);
    return null;
  }
}

async function callGroq(prompt) {
  try {
    const res = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompt }],
      },
      {
        headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
      }
    );
    return res.data.choices[0].message.content;
  } catch (err) {
    console.error("Groq error:", err.response?.data || err.message);
    return null;
  }
}

async function callDeepSeek(prompt) {
  try {
    const res = await axios.post(
      "https://api.deepseek.com/chat/completions",
      {
        model: "deepseek-chat",
        messages: [{ role: "user", content: prompt }],
      },
      {
        headers: { Authorization: `Bearer ${DEEPSEEK_API_KEY}` },
      }
    );
    return res.data.choices[0].message.content;
  } catch (err) {
    console.error("DeepSeek error:", err.response?.data || err.message);
    return null;
  }
}

// ---------- Judge function ----------

async function judgeBestAnswer(prompt, answers) {
  // answers = { gemini, groq, deepseek }
  const validAnswers = Object.entries(answers).filter(([_, v]) => v);

  if (validAnswers.length === 0) {
    return "Sorry, all AI providers failed to respond. Please try again.";
  }

  if (validAnswers.length === 1) {
    return validAnswers[0][1];
  }

  const judgePrompt = `
You are an expert judge. A user asked this question:
"${prompt}"

Here are answers from different AI models:

${validAnswers.map(([name, text], i) => `Answer ${i + 1} (${name}):\n${text}`).join("\n\n")}

Pick the single BEST answer based on accuracy, clarity, and completeness.
Return ONLY the best answer text itself, rewritten cleanly if needed.
Do NOT mention which model it came from. Do NOT add commentary like "Answer 2 is best".
Just output the final best answer directly.
`;

  // Use Gemini as the judge (fast + free)
  const judged = await callGemini(judgePrompt);
  return judged || validAnswers[0][1];
}

// ---------- Main route ----------

app.post("/api/ask", async (req, res) => {
  const { prompt } = req.body;

  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: "Prompt is required" });
  }

  try {
    const [gemini, groq, deepseek] = await Promise.all([
      callGemini(prompt),
      callGroq(prompt),
      callDeepSeek(prompt),
    ]);

    const bestAnswer = await judgeBestAnswer(prompt, {
      gemini,
      groq,
      deepseek,
    });

    res.json({ answer: bestAnswer });
  } catch (err) {
    console.error("Server error:", err.message);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.get("/", (req, res) => {
  res.send("MultiMind AI backend is running ✅");
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});