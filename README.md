# Cloudflare Enterprise Estimator

A world-class pricing calculator and configuration tool for Cloudflare Application Security solutions. This application enables Sales Engineers and Solutions Architects to quickly build complex multi-year proposals, generate AI-powered analysis, and export professional quotations in multiple formats (PDF, DOCX, Excel).

## 🚀 Key Features

- **Multi-Year Projections:** Calculate costs across a 1, 2, or 3-year term with automatic growth modeling.
- **AI Configuration Assistant:** Input natural language requirements (e.g., "E-commerce startup with 10M requests") and let Gemini generate the optimal module configuration.
- **AI Proposal Analysis:** Generate executive summaries and strategic value drivers based on the selected security stack.
- **Real-time Exchange Rates:** Automatically fetches the latest USD to VND rates from Vietcombank using Google Search grounding.
- **Multi-Format Export:** 
  - **PDF:** Formal branded quotation with support for Vietnamese/English.
  - **DOCX:** Editable Word document for further customization.
  - **Excel:** Detailed cost breakdown for internal financial analysis.
- **Modern UI/UX:** Responsive design built with Tailwind CSS, interactive charts with Recharts, and persistent configuration saving.

## 🛠 Tech Stack

- **Frontend:** React 19, TypeScript
- **Styling:** Tailwind CSS
- **AI Engine:** Google Gemini API (`@google/genai`)
- **Charts:** Recharts
- **Export Engines:** `jspdf`, `docx`, `xlsx` (SheetJS)
- **Icons:** Lucide React

---

## 💻 Local Development

### Prerequisites
- A modern web browser.
- A Google Gemini API Key (get one at [aistudio.google.com](https://aistudio.google.com/)).

### Running the App
Since this project uses modern ES modules and `importmap`, you can serve it using any static file server.

1.  **Clone the repository.**
2.  **Set your API Key:** The application expects `process.env.API_KEY` to be available. In a local development environment, you might need to use a tool like `vite` or a simple server that can inject environment variables.
3.  **Serve the files:**
    ```bash
    # If using Python
    python -m http.server 8000
    
    # If using Node/npx
    npx serve .
    ```

---

## 🌐 Deployment Instructions

### Option 1: Vercel (Recommended)
Vercel provides the easiest deployment for React-based SPAs.

1.  **Create a New Project:** Connect your GitHub/GitLab repository to Vercel.
2.  **Configure Environment Variables:**
    - Go to **Project Settings** > **Environment Variables**.
    - Add `API_KEY` with your Google Gemini API key as the value.
3.  **Build Settings:**
    - If you are using a build tool (like Vite): Set build command to `npm run build` and output directory to `dist`.
    - If serving the raw files (current structure): Set the **Build Command** to `NONE` and **Output Directory** to `.`.
4.  **Deploy:** Click Deploy.

### Option 2: Netlify
1.  **New Site from Git:** Connect your repository.
2.  **Environment Variables:** Add `API_KEY` under **Site configuration** > **Environment variables**.
3.  **Publish Directory:** Set to `.` (the root) if no build step is used.

### Option 3: Static Hosting (S3, Nginx, GitHub Pages)
Because this app relies on `process.env.API_KEY` being injected at runtime or build time:
1.  **Static Replacement:** You may need to replace `process.env.API_KEY` in `geminiService.ts` with your actual key string if your hosting provider does not support environment variable injection into client-side JS.
    - *Warning:* Be careful not to commit your plain-text API key to public repositories.
2.  **Upload:** Upload `index.html`, `index.tsx`, and all subfolders (`components/`, `services/`, `constants.ts`, `types.ts`) to your server.

---

## ⚠️ Important Notes

- **API Key Security:** The `API_KEY` is used client-side. For production use with external users, it is recommended to proxy these requests through a backend to keep your API key secret.
- **Vietnamese Language Support:** The export service uses custom font loading (`Roboto`) to ensure Vietnamese characters render correctly in PDF exports. Word (DOCX) exports use `Times New Roman` as the default for maximum compatibility.
- **Browser Compatibility:** This app uses modern CSS features and ES modules. It is optimized for the latest versions of Chrome, Edge, and Safari.

---

## 📄 License
Internal use only. Copyright © 2025 FPT Telecom.