import { GoogleGenAI } from "@google/genai";
import { AppState, PricingItem, YearlyConfig } from "../types";

// Helper to format currency for the prompt
const fmt = (val: number) => `$${val.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

// --- OPENROUTER FALLBACK IMPLEMENTATION ---
const callOpenRouter = async (prompt: string, systemInstruction: string, jsonMode: boolean = false): Promise<string> => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OpenRouter API Key is missing. Cannot use fallback.");
  }

  // Use a reliable model on OpenRouter, preferably similar to Gemini Flash
  const model = "google/gemini-2.0-flash-001"; 

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": typeof window !== 'undefined' ? window.location.origin : "https://localhost",
      "X-Title": "Cloudflare Estimator"
    },
    body: JSON.stringify({
      model: model,
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: prompt }
      ],
      response_format: jsonMode ? { type: "json_object" } : undefined,
      temperature: 0.7,
      max_tokens: 2000,
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter API Error: ${response.status} ${response.statusText} - ${errText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || "";
};

export const generateProposalAnalysis = async (
  state: AppState,
  pricingItems: PricingItem[],
  totals: { year1: number; year2: number; year3: number; total: number }
): Promise<string> => {
  
  // Construct a text representation of the configuration
  const configSummary = pricingItems.map(item => {
    const q1 = state.quantities.year1[item.id] || 0;
    const q2 = state.quantities.year2[item.id] || 0;
    const q3 = state.quantities.year3[item.id] || 0;
    
    // Optimize prompt for 1 year deals
    if (state.duration === 1) {
         if (q1 === 0) return null;
         return `- ${item.name}: ${q1}`;
    }

    if (q1 === 0 && q2 === 0 && q3 === 0) return null;
    return `- ${item.name}: Y1(${q1}), Y2(${q2}), Y3(${q3})`;
  }).filter(Boolean).join('\n');

  const prompt = `
    You are an expert Solutions Architect for Cloudflare. 
    Review the following pricing configuration for a client proposal (${state.duration}-Year Deal).
    
    Currency Exchange Rate used: 1 USD = ${state.exchangeRate.toLocaleString()} VND.

    **Configuration Summary:**
    ${configSummary}
    
    **Financials (USD):**
    - Year 1 Total: ${fmt(totals.year1)}
    ${state.duration >= 2 ? `- Year 2 Total: ${fmt(totals.year2)}` : ''}
    ${state.duration >= 3 ? `- Year 3 Total: ${fmt(totals.year3)}` : ''}
    - Grand Total (${state.duration} Years): ${fmt(totals.total)}
    - Includes Implementation Service: ${state.includeImplementation ? 'Yes' : 'No'}
    - Premium Success Support: ${state.premiumSuccessRate > 0 ? 'Included (20%)' : 'Not Included'}

    **Task:**
    1. Write a professional "Executive Summary" paragraph highlighting the scale of the solution.
    2. Provide a bulleted list of "Key Value Drivers" based on the selected modules (e.g., if Bot Management is selected, mention protection against automated attacks).
    3. Analyze the year-over-year growth (if applicable). Is it aggressive or conservative?
    4. Provide 1 strategic recommendation to optimize value.

    **Guardrails:**
    - Strictly limit your analysis to the provided configuration and Cloudflare security/performance context.
    - Do not discuss politics, general world knowledge, or competitors unless relevant to a comparison (e.g., legacy hardware).
    - If the configuration is empty or nonsensical, provide a polite generic recommendation to review the inputs.

    Output in Markdown format. Keep it concise and professional.
  `;

  const systemInstruction = "You are a helpful, professional sales engineer assistant specialized in Cloudflare solutions.";

  // Try Gemini first
  try {
    if (!process.env.API_KEY) throw new Error("Gemini API Key missing");
    
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        systemInstruction: systemInstruction,
        thinkingConfig: { thinkingBudget: 0 }
      }
    });

    return response.text || "Could not generate analysis.";

  } catch (geminiError) {
    console.warn("Gemini API failed for Analysis, trying OpenRouter fallback...", geminiError);
    
    // Fallback to OpenRouter
    try {
      const result = await callOpenRouter(prompt, systemInstruction);
      return result || "Could not generate analysis via fallback.";
    } catch (fallbackError) {
      console.error("OpenRouter Fallback also failed:", fallbackError);
      throw new Error("Failed to generate analysis (both primary and fallback APIs failed).");
    }
  }
};

export const generateConfigurationFromPrompt = async (
  userRequirement: string,
  pricingItems: PricingItem[]
): Promise<{ 
  quantities: { year1: YearlyConfig; year2: YearlyConfig; year3: YearlyConfig };
  duration: number;
  discountRate: number;
  explanation: string;
}> => {

  const itemList = pricingItems.map(item => 
    `- ID: "${item.id}" | Name: "${item.name}" | Unit: ${item.unit} | IsBaseFee: ${item.isBaseFee || false} | Parent: ${item.associatedBaseFeeId || 'none'}`
  ).join('\n');

  const prompt = `
    You are a Cloudflare Pricing Estimator AI. 
    The user will provide a description of their web application, traffic scale, and security needs.
    Your job is to translate this description into a numeric configuration for the pricing calculator.

    **Available Pricing Items:**
    ${itemList}

    **Rules for Configuration:**
    1. **Monthly Averages:** The values you provide are MONTHLY averages. (e.g., 50 Million requests/month).
    2. **Base Fees:** If you add quantity to a child item (e.g., 'bot_mgmt_req'), you MUST set the associated parent Base Fee (e.g., 'bot_mgmt_base') to 1.
    3. **Base Fees (Toggle):** For any item where IsBaseFee is true, set the value to 1 to enable it, or 0 to disable it.
    4. **Growth:** If the user implies growth (e.g., "fast growing", "startup"), increase quantities for Year 2 and Year 3 significantly. If stable, keep them similar.
    5. **Defaults:** 
       - Always enable 'waf_base'.
       - 'primary_domain' should be at least 1.
       - 'l7_traffic' (TB) usually correlates with 'http_requests'. 
         Use approx 100KB per request for standard websites (10M reqs ≈ 1TB).
         Use approx 2KB per request ONLY for API-heavy traffic or if explicitly stated.
    6. **Deal Terms (Duration & Discount):**
       - Analyze the user text for cues about the deal length (e.g., "pilot", "proof of concept" = 1 Year. "Strategic", "Long term" = 3 Years). Default to 3 Years if unspecified.
       - Analyze for discount cues (e.g., "tight budget", "startup", "partner pricing"). Suggest a discount rate (e.g., 10, 15, 20) if appropriate. Default to 0.
    
    **GUARDRAILS:**
    - You are strictly a configuration extraction engine. 
    - If the User Requirement is completely unrelated to web traffic, IT security, or Cloudflare (e.g., "Write a poem", "What is the capital of France"), you must IGNORE it.
    - In case of irrelevant input, return the default 3-year configuration with Duration: 3, Discount: 0, and set "explanation" to: "The input provided was unrelated to Cloudflare pricing configuration. Please describe your web traffic or security needs."

    **Output Format:** Return ONLY a valid JSON object. Do not use Markdown code blocks.
    
    **JSON Structure:**
    {
      "duration": number, // 1, 2, or 3
      "discountRate": number, // 0 to 100
      "explanation": string, // A brief, professional explanation (2-3 sentences) of WHY you chose the duration, discount, and key quantity estimates.
      "quantities": {
        "year1": { "item_id": number, ... },
        "year2": { "item_id": number, ... },
        "year3": { "item_id": number, ... }
      }
    }
    
    **User Requirement:**
    "${userRequirement}"
  `;

  // Define parsing logic helper
  const parseResult = (text: string) => {
    const jsonStr = text.replace(/^```json/, '').replace(/```$/, '');
    const result = JSON.parse(jsonStr);
    return {
      quantities: result.quantities || { year1: {}, year2: {}, year3: {} },
      duration: result.duration || 3,
      discountRate: result.discountRate || 0,
      explanation: result.explanation || "Configuration generated based on provided requirements."
    };
  };

  // Try Gemini First
  try {
    if (!process.env.API_KEY) throw new Error("Gemini API Key missing");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });

    const text = response.text?.trim() || "{}";
    return parseResult(text);

  } catch (geminiError) {
    console.warn("Gemini API failed for Config, trying OpenRouter fallback...", geminiError);

    // Fallback to OpenRouter
    try {
       const text = await callOpenRouter(prompt, "You are a Cloudflare Pricing Estimator AI.", true);
       return parseResult(text);
    } catch (fallbackError) {
       console.error("OpenRouter Fallback also failed:", fallbackError);
       throw new Error("Failed to generate configuration from text (both APIs failed).");
    }
  }
};

export const getRealtimeExchangeRate = async (): Promise<{ rate: number, source: string | null }> => {
  if (!process.env.API_KEY) {
    // If we don't have Gemini key, we can't use Google Search grounding easily.
    // Return default immediately to fallback.
    return { rate: 25500, source: null };
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Prompt specifically asks for the number to minimize parsing logic
  const prompt = `
    Find the current selling exchange rate (Tỷ giá Bán) for 1 USD to VND from Vietcombank.
    Return a JSON object with a single field "rate" containing the numeric integer value (e.g. 25400).
    Do not add any other text or markdown formatting.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        // responseMimeType: "application/json" // Not supported with tools
      }
    });

    let text = response.text?.trim();
    if (!text) throw new Error("Empty response");
    
    // Cleanup markdown if present (model might add it anyway)
    text = text.replace(/^```json\s*/, '').replace(/^```\s*/, '').replace(/\s*```$/, '');
    
    let rate = 0;
    try {
        const json = JSON.parse(text);
        rate = Number(json.rate);
    } catch (e) {
        // Fallback regex if JSON parse fails
        // Try to match a number format like 25,400 or 25400
        const match = text.match(/2\d{1}[,.]?\d{3}/);
        if (match) {
           rate = parseInt(match[0].replace(/[,.]/g, ''), 10);
        } else {
           const anyNum = text.match(/\d+/);
           if (anyNum) rate = parseInt(anyNum[0], 10);
        }
    }
    
    // Extract Source URL from grounding chunks
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    let sourceUrl = null;
    
    for (const chunk of chunks) {
      if (chunk.web?.uri) {
        sourceUrl = chunk.web.uri;
        break; // Just take the first valid source
      }
    }

    if (!isNaN(rate) && rate > 20000 && rate < 30000) {
      return { rate, source: sourceUrl };
    }
    
    throw new Error("Retrieved rate seems invalid (" + rate + ")");
  } catch (error) {
    console.error("Gemini Search Rate Error:", error);
    // Return a safe fallback instead of throwing, to prevent app crash
    return { rate: 26500, source: null }; 
  }
};
