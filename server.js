const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');
const fetch = require('node-fetch');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// Serve 3D models from the specific Windows path requested
// We mount this desktop directory as /models so the browser can easily load them.
const modelsPath = 'C:\\Users\\LENOVO\\OneDrive\\Desktop\\systems';
app.use('/models', express.static(modelsPath));

// Default route to serve index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const fs = require('fs');
app.post('/api/debug', (req, res) => {
    fs.writeFileSync('debug-log.json', JSON.stringify(req.body, null, 2));
    res.sendStatus(200);
});

// Perplexity AI Endpoint: Patient Analysis
app.post('/api/analyze-patient', async (req, res) => {
    try {
        const { age, gender, bp, sugar, bodyPart, intensity, duration, activity, swelling, symptoms, injury } = req.body;

        const prompt = `Medical assessment for localized pain.
Patient Details:
- Age: ${age}
- Gender: ${gender}
- Blood Pressure: ${bp || 'Not provided'}
- Sugar Level: ${sugar || 'Not provided'}

Pain Details:
- Location: ${bodyPart}
- Intensity: ${intensity}
- Duration: ${duration} days
- Trigger Activity: ${activity}
- Swelling: ${swelling}
- Other Symptoms: ${symptoms || 'None'}
- Previous Injury: ${injury}

Please provide a structured response with the following sections EXACTLY as named (do not use markdown bolding in the section headers, just exactly the text, preferably separated by newlines, so they are easy to parse, or provide JSON. Actually, please provide valid JSON format with the following keys):
{
  "possibleCauses": ["cause 1", "cause 2"],
  "riskLevel": "Low / Medium / High",
  "whenToSeeDoctor": "explanation",
  "homeCareAdvice": ["advice 1", "advice 2"],
  "urgencyLevel": "1-10 (10 being highest)"
}`;

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                systemInstruction: {
                    parts: [{ text: 'You are an advanced AI medical assistant providing localized pain assessment.' }]
                },
                contents: [{
                    parts: [{ text: prompt }]
                }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Gemini API Error: ${response.status} - ${errText}`);
        }

        const data = await response.json();
        const resultText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        res.json({ result: resultText });
    } catch (error) {
        console.error('Error in analyze-patient:', error);
        res.status(500).json({ error: 'Failed to analyze patient data.' });
    }
});

// Perplexity AI Endpoint: Doctor Analysis
app.post('/api/analyze-doctor', async (req, res) => {
    try {
        const { theme, partName, description } = req.body;

        const prompt = `Medical explanation for anatomy structure.
System: ${theme}
Structure: ${partName}
Doctor Question/Description: ${description}

Please provide a structured response, preferably as valid JSON with the following keys:
{
  "anatomyDescription": "Detailed anatomy description",
  "function": "Function of the structure",
  "commonDisorders": ["disorder 1", "disorder 2"],
  "symptoms": ["symptom 1", "symptom 2"],
  "clinicalRelevance": "Clinical relevance explanation",
  "diagnosticMethods": ["method 1", "method 2"]
}`;
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                systemInstruction: {
                    parts: [{ text: 'You are an advanced AI medical assistant providing anatomical analysis to doctors.' }]
                },
                contents: [{
                    parts: [{ text: prompt }]
                }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Gemini API Error: ${response.status} - ${errText}`);
        }

        const data = await response.json();
        const resultText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        res.json({ result: resultText });
    } catch (error) {
        console.error('Error in analyze-doctor:', error);
        res.status(500).json({ error: 'Failed to analyze doctor data.' });
    }
});

// Perplexity AI Endpoint: Health Suggestions
app.post('/api/health-suggestions', async (req, res) => {
    try {
        const { age, gender, bp, sugar, hr } = req.body;

        const prompt = `Provide health suggestions and recommended food items for a ${age} year old ${gender}.
Vitals: BP: ${bp || 'Unknown'}, Sugar: ${sugar || 'Unknown'}, Heart Rate: ${hr || 'Unknown'}.
Please provide a simple, uplifting response. 
Format requirements:
- Return exactly 5 short, single-line sentences.
- Do NOT use paragraphs.
- Include a mix of lifestyle suggestions and specific healthy food items to consider based on these vitals.
- Provide the output as a valid JSON array of strings, for example: ["Suggestion 1", "Suggestion 2"]`;

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                systemInstruction: {
                    parts: [{ text: 'You are a concise, helpful virtual health assistant.' }]
                },
                contents: [{
                    parts: [{ text: prompt }]
                }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error('Gemini API Error Response:', errText);
            throw new Error(`Gemini API Error: ${response.status} - ${errText}`);
        }

        const data = await response.json();
        const resultText = data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        res.json({ result: resultText });
    } catch (error) {
        console.error('Error in health-suggestions:', error);
        res.status(500).json({ error: 'Failed to fetch suggestions.', details: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
