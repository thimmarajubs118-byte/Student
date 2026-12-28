export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "AI service is not configured. Add OPENAI_API_KEY in Vercel Environment Variables (or your local .env.local)." });
  }
  const { task, subject, topic, subtopic = "", level = "Medium", count = 8, questions = [] } = req.body || {};
  if (!subject || !topic) return res.status(400).json({ error: "Subject and topic are required." });

  let system = "You are a careful educational tutor. Write accurate, clear, age-appropriate educational content. Do not invent citations or claim certainty where uncertain.";
  let prompt = "";
  let format = null;

  if (task === "notes") {
    prompt = `Create well-structured study notes for a student.\nSubject: ${subject}\nTopic: ${topic}\nSubtopic: ${subtopic || "Not specified"}\n\nInclude introduction, meaning, definition, detailed explanation, important factors, characteristics, types (if relevant), advantages, disadvantages or limitations, applications, real-life examples and conclusion. Use clear headings, concise bullet points and examples. Do not include sections that do not make sense for the topic.`;
  } else if (task === "questions") {
    format = { type: "json_object" };
    prompt = `Generate exactly ${Math.min(Math.max(Number(count) || 8, 1), 20)} different educational practice questions.\nSubject: ${subject}\nTopic: ${topic}\nSubtopic: ${subtopic || "Not specified"}\nDifficulty: ${level}\nReturn JSON only in this shape: {"questions":[{"question":"...","options":["A...","B...","C...","D..."],"answer":"...","explanation":"...","type":"mcq"}]}. Include a mix of MCQ and short-answer questions. For short-answer questions, options can be an empty array. Answers must be correct and explanations should be brief.`;
  } else if (task === "evaluate") {
    format = { type: "json_object" };
    prompt = `Evaluate the student's answers fairly using the expected answers as a guide. Give partial credit for correct concepts and do not require exact wording. Subject: ${subject}; Topic: ${topic}. Questions and answers: ${JSON.stringify(questions).slice(0, 18000)}. Return JSON only: {"score":number,"total":number,"feedback":"overall feedback","items":[{"feedback":"brief question-specific feedback"}]}. Score should be between 0 and total.`;
  } else {
    return res.status(400).json({ error: "Unknown generation task." });
  }

  try {
    const body = {
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
      temperature: task === "questions" ? 0.85 : 0.4
    };
    if (format) body.response_format = format;
    const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await upstream.json();
    if (!upstream.ok) return res.status(upstream.status).json({ error: data.error?.message || "AI provider request failed." });
    const content = data.choices?.[0]?.message?.content || "";
    if (task === "notes") return res.status(200).json({ content });
    let parsed;
    try { parsed = JSON.parse(content); } catch { return res.status(502).json({ error: "The AI response could not be parsed. Please try again." }); }
    return res.status(200).json(parsed);
  } catch (error) {
    return res.status(500).json({ error: "Unable to contact the AI service. Please try again." });
  }
}
