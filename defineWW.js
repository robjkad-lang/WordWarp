module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }

  const word = (body && body.word) ? String(body.word).trim() : "";
  if (!word) return res.status(400).json({ error: "No word provided" });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "ANTHROPIC_API_KEY is not set in Vercel environment variables" });

  const prompt = `You are a dictionary. For the word "${word}", return ONLY a valid JSON object with this exact structure. No markdown, no code fences, no extra text — raw JSON only:
{
  "word": "${word}",
  "pronunciation": "phonetic pronunciation here",
  "partOfSpeech": "noun/verb/adjective/etc",
  "definitions": [
    { "meaning": "definition 1", "example": "example sentence" },
    { "meaning": "definition 2 if applicable", "example": "example sentence" }
  ],
  "simpleDefinition": "definition a 5-year-old would understand",
  "complexDefinition": "academic/scholarly definition with technical language",
  "etymology": "2-3 sentences about the word history and origin",
  "funFact": "one interesting or surprising fact about this word"
}`;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error("Anthropic API error " + response.status + ": " + errText.slice(0, 200));
    }

    const data = await response.json();
    const text = (data.content && data.content[0] && data.content[0].text) ? data.content[0].text : "";

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      const match = text.match(/\{[\s\S]*\}/);
      if (match) {
        parsed = JSON.parse(match[0]);
      } else {
        throw new Error("Could not parse model response as JSON");
      }
    }

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Unknown error" });
  }
};
