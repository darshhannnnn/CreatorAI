

https://github.com/user-attachments/assets/77402ce1-06d0-44c4-9469-b66abe4ec736

<div align="center">

<img src="CreatorAI/public/creatorai-mark.svg" width="72" alt="CreatorAI logo" />

# CreatorAI

### Create once. *Publish everywhere.*

**The AI-powered creator operating platform.** One workspace that turns ideas, scripts and raw footage into platform-ready content, without taking creative control away from the creator.

[![Live UI v2.0](https://img.shields.io/badge/Live_UI-v2.0-000000?style=for-the-badge)](https://github.com/darshhannnnn/CreatorAI)
[![Next.js](https://img.shields.io/badge/Next.js-16-101114?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-101114?style=for-the-badge&logo=react&logoColor=7c8cff)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-101114?style=for-the-badge&logo=tailwindcss&logoColor=aab4ff)](https://tailwindcss.com/)
[![Vertex AI](https://img.shields.io/badge/Vertex_AI-Gemini_+_Veo-101114?style=for-the-badge&logo=googlecloud&logoColor=7c8cff)](https://cloud.google.com/vertex-ai)
[![Vercel AI SDK](https://img.shields.io/badge/Vercel_AI_SDK-6-101114?style=for-the-badge&logo=vercel&logoColor=white)](https://ai-sdk.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-101114?style=for-the-badge&logo=mongodb&logoColor=6ae7bd)](https://www.mongodb.com/atlas)
[![Neo4j](https://img.shields.io/badge/Neo4j-Aura-101114?style=for-the-badge&logo=neo4j&logoColor=aab4ff)](https://neo4j.com/cloud/aura/)

**8 specialised AI agents · Visual workflow canvas · Asset knowledge graph · Video & Photo Studios · Vertex AI guardrails**

[Overview](#-overview) · [Demo Video](#-product-demo-v1-walkthrough) · [Screens](#-a-tour-of-the-product) · [Architecture](#-architecture) · [Agents](#-the-agent-pipeline) · [Quick start](#-quick-start) · [API](#-api-reference) · [Design system](#-design-system)

<br />

<img src="docs/images/landing-hero.png" alt="CreatorAI landing page hero: Create once. Publish everywhere." width="100%" />

</div>

---

## 🎬 Product Demo *(v1 Walkthrough)*

> [!NOTE]
> **Recorded on v1 · Live site is v2:** The full end-to-end workflow below is still accurate (workflow canvas, asset knowledge graph, multi-agent script-to-video pipeline, Video Studio timeline with Veo continuity, Photo Studio, and multi-platform publishing). It was recorded before the **v2 UI redesign** — a v2 walkthrough is coming soon.

https://github.com/user-attachments/assets/c9da402f-645a-4b68-a0f5-01a4d0533615

<details>
<summary><b>What's new in v2 vs. the v1 video above</b></summary>

- Scroll-driven 3D particle landing page (`@react-three/fiber` + GSAP ScrollTrigger) with the exact reaching-hands opening
- Unified space-black (`#000000`) theme across every page
- Updated geometric CreatorAI logo mark and SVG favicon

</details>












---

## ✦ Overview

Creating content is already hard. Moving from **idea → script → footage → edit → publishing** usually means bouncing between six different tools: a notes app, docs, cloud storage, a video editor, a calendar, and every platform's own upload flow. Assets get scattered, context is lost at every hand-off and the same work is done again and again.

**CreatorAI** keeps the context with the content. Give it a brief, a script and the matching footage (or its transcript), and a pipeline of AI agents will:

- 🧠 **understand** the niche, audience, format, tone and creator voice;
- 🗂️ **organise** every person, brand, asset and segment into a searchable **asset graph**;
- 🎬 **align** script beats with footage timestamps and flag retakes, ad-libs and coverage gaps;
- ✍️ **write** hooks, rewrites, captions and per-platform adaptations in the creator's voice;
- ✂️ **find** the clip-worthy moments and plan vertical short-form clips, then render them with **Veo**;
- 🖼️ **design** thumbnails and titles, editable in a Figma-style **Photo Studio**;
- ✅ **validate** claims, sponsor disclosures, brand voice and platform risk before anything ships.

Every suggestion stays editable. **AI assists. You decide.**

<p align="center">
  <img src="docs/images/landing-problem.png" alt="The creator problem: your workflow should not live in six different tabs" width="100%" />
</p>

### Feature map

| | Capability | What it means for the creator |
|---|---|---|
| 🗂️ | **Asset management** | One home for videos, B-roll, images and audio, linked to the people, segments and pillars they belong to |
| ✍️ | **Script & hook generation** | Scroll-stopping hooks, rewrites, captions and CTAs written in the creator's own voice |
| 🎞️ | **Script-to-video understanding** | Every script beat mapped to footage timestamps, with gaps, retakes and ad-libs flagged |
| ✂️ | **Automated clip generation** | Long-form footage in, short-form vertical clips out, rendered with Veo 3.1 |
| 🎛️ | **AI-assisted editing that stays editable** | Video Studio timeline and Photo Studio canvas; every AI output is a draft you can change |
| 🌐 | **Multi-platform adaptation** | YouTube, Shorts, Reels, TikTok, Facebook today; LinkedIn and X formats planned |
| 🔀 | **Content workflow** | A visual, drag-and-drop canvas of agents that carries context from step to step |
| 📈 | **Creator intelligence** | Ask questions about your own content, assets and production patterns |

---

## ✦ A tour of the product

<table>
  <tr>
    <td width="50%"><img src="docs/images/landing-workflow.png" alt="From first thought to final post" /></td>
    <td width="50%"><img src="docs/images/landing-intelligence.png" alt="Script-to-video intelligence" /></td>
  </tr>
  <tr>
    <td align="center"><b>One connected workflow</b><br /><sub>Capture the idea → shape the story → make more from footage → publish with purpose</sub></td>
    <td align="center"><b>Script-to-video intelligence</b><br /><sub>The footage finally understands the brief</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/landing-platforms.png" alt="One source, many native formats" /></td>
    <td width="50%"><img src="docs/images/landing-control.png" alt="Creative control stays with the creator" /></td>
  </tr>
  <tr>
    <td align="center"><b>Multi-platform by design</b><br /><sub>One source, many native formats</sub></td>
    <td align="center"><b>AI assists. You decide.</b><br /><sub>Clips, hooks, edits and publishing are always the creator's call</sub></td>
  </tr>
</table>

### The workflow canvas

Each workflow is a graph of agents on a [React Flow](https://reactflow.dev/) canvas. The reasoning model writes an **AI Strategy** explaining why the workflow is shaped the way it is; each node shows its status, input prompt and output, and can be re-run on its own.

<img src="docs/images/app-canvas.png" alt="Workflow canvas with AI strategy and eight agent nodes" width="100%" />

### Video Studio and Photo Studio

Clicking the **Short-Form Clip Generator** opens the **Video Studio**: scenes, a 9:16 player with burned-in caption preview, a multi-track timeline (scenes + captions), SRT export and Veo generation per scene. Clicking the **Thumbnail Designer** opens the **Photo Studio**: a Figma-style canvas with layers, text, shapes, stickers, snapping and alignment, filters, crop and rotate, and AI background generation with three variants at a time.

<table>
  <tr>
    <td width="50%"><img src="docs/images/app-video-studio.png" alt="Video Studio" /></td>
    <td width="50%"><img src="docs/images/app-photo-studio.png" alt="Photo Studio" /></td>
  </tr>
  <tr>
    <td align="center"><b>Video Studio</b><br /><sub>Scenes · caption track · Veo clips · SRT export</sub></td>
    <td align="center"><b>Photo Studio</b><br /><sub>Layers · text · shapes · stickers · filters · AI backgrounds</sub></td>
  </tr>
</table>

### Dashboard, agent output and onboarding

<table>
  <tr>
    <td width="50%"><img src="docs/images/app-dashboard.png" alt="Creator dashboard" /></td>
    <td width="50%"><img src="docs/images/app-agent-detail.png" alt="Agent detail modal" /></td>
  </tr>
  <tr>
    <td align="center"><b>Dashboard</b><br /><sub>Pipeline KPIs, production activity and completion</sub></td>
    <td align="center"><b>Agent detail</b><br /><sub>Output summary, full structured result, input and prompt</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/app-create-light.png" alt="Workflow generator in light mode" /></td>
    <td width="50%"><img src="docs/images/app-login.png" alt="Sign in" /></td>
  </tr>
  <tr>
    <td align="center"><b>Workflow generator</b> (light theme)<br /><sub>Describe the project, upload a script, start from an example</sub></td>
    <td align="center"><b>Sign in</b><br /><sub>Credentials or Google, NextAuth sessions</sub></td>
  </tr>
</table>

---

## ✦ Architecture

### System overview

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#17191e','primaryTextColor':'#f7f7f5','primaryBorderColor':'#7c8cff','lineColor':'#7c8cff','secondaryColor':'#1f2128','tertiaryColor':'#101114','clusterBkg':'#101114','clusterBorder':'#363944','fontFamily':'Inter, sans-serif'}}}%%
flowchart LR
    subgraph Client["🖥️ Browser · Next.js 16 / React 19"]
        LP["Landing & Auth<br/>(design system)"]
        DB["Dashboard"]
        WC["Workflow Canvas<br/>React Flow"]
        VS["Video Studio<br/>timeline + captions"]
        PS["Photo Studio<br/>Konva canvas"]
        AE["AI Script Editor<br/>+ Story Graph 2D/3D"]
    end

    subgraph Server["⚙️ Next.js Route Handlers"]
        AUTH["/api/auth<br/>NextAuth"]
        WF["/api/creatorai/workflows<br/>generate · execute · strategy · save"]
        MEDIA["/api/creatorai<br/>generate-image · generate-video · upload"]
        GRAPH["/api/story-graph<br/>ingest · edit · overview"]
        SE["/api/script-editor<br/>agent · correct · sync-graph"]
        ASSETS["/api/assets<br/>/api/studio/workspace"]
    end

    subgraph AI["🧠 AI layer (lib/)"]
        PROV["ai-provider.ts<br/>model chain + fallback"]
        EXEC["agents/ai-sdk-executor.ts<br/>8 agent executors"]
        TOOLS["agents/graph-tools.ts<br/>graph CRUD tools"]
        SAFE["safety.ts<br/>Vertex guardrails"]
    end

    subgraph Google["☁️ Google Cloud · Vertex AI"]
        PRO["Gemini 3.1 Pro<br/>planning"]
        FLASH["Gemini 3.x Flash<br/>agents"]
        IMG["Gemini Image<br/>thumbnails"]
        VEO["Veo 3.1<br/>video clips"]
    end

    subgraph Data["🗄️ Data"]
        MONGO[("MongoDB Atlas<br/>users · workflows · assets · videos")]
        NEO[("Neo4j Aura<br/>asset graph")]
        FS[("Local asset store<br/>data/assets")]
    end

    Client -->|fetch / session cookie| Server
    WF --> EXEC --> PROV
    SE --> TOOLS
    GRAPH --> TOOLS
    MEDIA --> SAFE
    PROV --> SAFE
    SAFE --> PRO & FLASH & IMG & VEO
    TOOLS --> NEO
    Server --> MONGO
    ASSETS --> FS
    AUTH --> MONGO
```

### What happens when you run a workflow

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#17191e','primaryTextColor':'#f7f7f5','primaryBorderColor':'#7c8cff','lineColor':'#aab4ff','actorBkg':'#17191e','actorBorder':'#7c8cff','actorTextColor':'#f7f7f5','signalColor':'#aab4ff','signalTextColor':'#7c8cff','labelTextColor':'#7c8cff','loopTextColor':'#7c8cff','labelBoxBkgColor':'#17191e','labelBoxBorderColor':'#7c8cff','noteBkgColor':'#e9ebff','noteTextColor':'#18191d','fontFamily':'Inter, sans-serif'}}}%%
sequenceDiagram
    autonumber
    actor C as Creator
    participant UI as Workflow Canvas
    participant G as /workflows/generate
    participant X as /workflows/execute
    participant P as Model chain (Vertex AI)
    participant N as Neo4j asset graph
    participant M as MongoDB

    C->>UI: Describe project + paste script / transcript
    UI->>G: brief
    G->>P: Gemini 3.1 Pro (high thinking) plans the agent graph
    P-->>G: nodes + edges (all 8 agents)
    G->>M: save ScriptWorkflow
    G-->>UI: render canvas + AI Strategy
    C->>UI: Run workflow
    loop for each agent in dependency order
        UI->>X: run agent with accumulated context
        X->>P: Gemini Flash + Zod schema (structured output)
        Note over P: safety filters on every call<br/>429/503/404 → next model in chain
        P-->>X: typed result
        X->>N: graph tools (asset graph agent only)
        X->>M: persist node output
        X-->>UI: stream status + output to the node
    end
    C->>UI: Open Video / Photo Studio, edit, export
```

### Model routing and guardrails

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#17191e','primaryTextColor':'#f7f7f5','primaryBorderColor':'#7c8cff','lineColor':'#7c8cff','edgeLabelBackground':'#17191e','textColor':'#7c8cff','attributeBackgroundColorOdd':'#1f2128','attributeBackgroundColorEven':'#17191e','fontFamily':'Inter, sans-serif'}}}%%
flowchart TD
    REQ["AI request"] --> TIER{"Task tier?"}
    TIER -->|planning · strategy| R1["gemini-3.1-pro-preview<br/>thinking: high"]
    TIER -->|agents · editor · graph| F1["gemini-3.6-flash"]
    TIER -->|thumbnails · images| I1["gemini-3.1-flash-image"]
    TIER -->|clips| V1["veo-3.1-fast-generate-001"]
    R1 -. "429 / 503 / 404" .-> R2["gemini-3.8-flash"]
    F1 -. "429 / 503 / 404" .-> F2["gemini-3.5-flash-lite"]
    I1 -. fallback .-> I2["gemini-3-pro-image"]
    V1 -. fallback .-> V2["veo-3.1-generate-001"]
    R1 & R2 & F1 & F2 & I1 & I2 & V1 & V2 --> S{"Vertex safety<br/>BLOCK_MEDIUM_AND_ABOVE"}
    S -->|ok| OUT["✅ Result"]
    S -->|blocked| BLK["⛔ 422 blocked_by_safety<br/>never retried, never rerouted"]

    style BLK fill:#3a1d22,stroke:#ff747c,color:#ffd6d9
    style OUT fill:#12302a,stroke:#6ae7bd,color:#bff5e2
```

### Incremental asset-graph editing

Full graph extraction runs only once. After that, script edits are diffed and a tool-using agent touches only what changed.

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#17191e','primaryTextColor':'#f7f7f5','primaryBorderColor':'#7c8cff','lineColor':'#aab4ff','actorBkg':'#17191e','actorBorder':'#7c8cff','actorTextColor':'#f7f7f5','signalColor':'#aab4ff','signalTextColor':'#7c8cff','labelTextColor':'#7c8cff','loopTextColor':'#7c8cff','labelBoxBkgColor':'#17191e','labelBoxBorderColor':'#7c8cff','noteBkgColor':'#e9ebff','noteTextColor':'#18191d','fontFamily':'Inter, sans-serif'}}}%%
sequenceDiagram
    participant E as Script editor
    participant S as /script-editor/sync-graph
    participant A as Graph Editor agent (Flash)
    participant T as Graph tools
    participant N as Neo4j

    E->>S: new script text
    S->>S: diff against graphSyncedText
    S->>T: prefetch nodes matching changed keywords
    S->>A: changed lines + relevant nodes
    loop up to N tool steps
        A->>T: search_graph / get_node
        A->>T: upsert_node / update_node / delete_node
        A->>T: link_nodes / unlink_nodes
        T->>N: Cypher (scoped to the workflow)
    end
    S-->>E: ops applied, graphSyncedText updated
```

### Data model

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#17191e','primaryTextColor':'#f7f7f5','primaryBorderColor':'#7c8cff','lineColor':'#7c8cff','edgeLabelBackground':'#17191e','textColor':'#7c8cff','attributeBackgroundColorOdd':'#1f2128','attributeBackgroundColorEven':'#17191e','fontFamily':'Inter, sans-serif'}}}%%
erDiagram
    USER ||--o{ SCRIPT_WORKFLOW : owns
    USER ||--o{ ASSET : uploads
    USER ||--o{ GENERATED_VIDEO : renders
    SCRIPT_WORKFLOW ||--|{ NODE : contains
    SCRIPT_WORKFLOW ||--o{ EDGE : connects
    SCRIPT_WORKFLOW ||--o{ GENERATED_VIDEO : produces
    NODE ||--o| STUDIO_PROJECT : "data.studio"
    NODE ||--o{ CLIP_EDIT : "data.clipEdits"

    USER {
        string email
        string name
        string encryptedApiKey
    }
    SCRIPT_WORKFLOW {
        string title
        string brief
        string strategy
        string studioKind
        string graphSyncedText
    }
    NODE {
        string agentType
        string status
        json result
        string prompt
    }
    ASSET {
        string kind
        string mimeType
        string fileName
        number size
    }
    GENERATED_VIDEO {
        string model
        string status
        string aspectRatio
        string url
    }
```

---

## ✦ The agent pipeline

Every workflow runs **eight agents**. Each one passes its output to the next as context, so the clip generator knows the hooks, the validator knows the timeline, and the thumbnail designer knows the clips.

| | Agent | Role | What it does |
|---|---|---|---|
| <img src="https://img.shields.io/badge/-%20-7c8cff?style=flat-square" /> | **Content Intelligence Core** | *The brain* | Finds the niche, format, audience, tone, structure and creator voice |
| <img src="https://img.shields.io/badge/-%20-2fbf8f?style=flat-square" /> | **Creator Asset Graph** | *The memory* | Organises people, brands, locations, assets, segments and pillars into Neo4j |
| <img src="https://img.shields.io/badge/-%20-f0a63a?style=flat-square" /> | **Script-to-Footage Aligner** | *The timeline sync* | Maps script beats to timestamps; finds gaps, retakes, ad-libs and pacing problems |
| <img src="https://img.shields.io/badge/-%20-ff747c?style=flat-square" /> | **Quality & Brand Validator** | *The editor* | Checks claims, sponsor disclosures, brand voice, platform risk and publish readiness |
| <img src="https://img.shields.io/badge/-%20-db347d?style=flat-square" /> | **Hook & Script Co-Writer** | *The muse* | Hooks, rewrites, B-roll ideas, content angles and per-platform adaptations |
| <img src="https://img.shields.io/badge/-%20-3478eb?style=flat-square" /> | **Creator Intelligence** | *Ask your content* | Answers questions about assets, segments and production patterns |
| <img src="https://img.shields.io/badge/-%20-8c6ce0?style=flat-square" /> | **Short-Form Clip Generator** | *The mic-drop* | Picks clip-worthy moments, writes short-form scripts and captions, renders vertical video |
| <img src="https://img.shields.io/badge/-%20-3fc6d4?style=flat-square" /> | **Thumbnail Designer** | *The cover art* | Title options, thumbnail concepts and colour palette, opened in the Photo Studio |

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#17191e','primaryTextColor':'#f7f7f5','primaryBorderColor':'#7c8cff','lineColor':'#aab4ff','edgeLabelBackground':'#17191e','fontFamily':'Inter, sans-serif'}}}%%
flowchart LR
    IN(["📝 Brief + script<br/>+ footage transcript"]) --> CI["🧠 Content Intelligence Core"]
    CI --> AG["🗂️ Creator Asset Graph"]
    CI --> IQ["🔎 Creator Intelligence"]
    AG --> AL["⏱️ Script-to-Footage Aligner"]
    AG --> HW["✍️ Hook & Script Co-Writer"]
    AL --> QV["✅ Quality & Brand Validator"]
    QV --> HW
    HW --> CG["✂️ Short-Form Clip Generator"]
    AG --> CG
    CG --> TD["🖼️ Thumbnail Designer"]
    CG --> VS[["🎬 Video Studio → Veo 3.1"]]
    TD --> PS[["🎨 Photo Studio → Gemini Image"]]

    style CI stroke:#7c8cff
    style AG stroke:#2fbf8f
    style AL stroke:#f0a63a
    style QV stroke:#ff747c
    style HW stroke:#db347d
    style IQ stroke:#3478eb
    style CG stroke:#8c6ce0
    style TD stroke:#3fc6d4
```

All agent output is validated with **Zod schemas** through the Vercel AI SDK (`generateObject`), retried with timeouts, and falls back to a typed empty result instead of crashing the workflow.

---

## ✦ Tech stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, shadcn/ui on Radix, lucide icons |
| **Canvas & editors** | React Flow (workflow), Konva + react-konva (Photo Studio), custom timeline (Video Studio), react-force-graph 2D/3D (asset graph) |
| **AI framework** | Vercel AI SDK 6 · `@ai-sdk/google-vertex` · `@google/genai` · Zod structured output · tool calling with `stepCountIs` |
| **AI models** | Gemini 3.1 Pro (planning) · Gemini 3.x Flash (agents) · Gemini image models · Veo 3.1 (video) |
| **Guardrails** | Vertex AI safety settings on every text, image and video request; Veo adult-only person generation |
| **Data** | MongoDB Atlas via Mongoose 9 · Neo4j Aura via neo4j-driver 6 · local asset store |
| **Auth & security** | NextAuth (credentials + Google), bcrypt, AES-256-GCM for stored API keys, per-user asset isolation |
| **Charts & state** | Recharts · Zustand |

---

## ✦ Quick start

### Prerequisites

- **Node.js 20.9+**
- **MongoDB** (Atlas free tier works)
- **Google Cloud project** with billing and the **Vertex AI API** enabled (recommended), or a Gemini API key
- **[Google Cloud CLI](https://cloud.google.com/sdk/docs/install)** for local Vertex AI authentication
- **Neo4j** (optional; Aura free tier works)

### 1 · Install

```bash
git clone https://github.com/kansara-krsh/BNB26_onlydevfans_Internal_Round.git
```

```bash
cd BNB26_onlydevfans_Internal_Round/CreatorAI
```

```bash
npm ci
```

### 2 · Configure `CreatorAI/.env.local`

```env
# ── Vertex AI (recommended, billed to your Google Cloud project) ──
GOOGLE_GENAI_USE_VERTEXAI=true
GOOGLE_CLOUD_PROJECT=your-project-id
GOOGLE_CLOUD_LOCATION=global
GOOGLE_CLOUD_MEDIA_LOCATION=us-central1

# ── Gemini Developer API (only used when Vertex is disabled) ──
GOOGLE_GEMINI_API_KEY=your_gemini_api_key

# ── Encryption secret for user API keys (32+ chars) ──
API_KEY_ENCRYPTION_SECRET=generate_a_random_32_char_string

# ── MongoDB (required) ──
MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/creatorai

# ── Neo4j (optional) ──
NEO4J_URI=neo4j+s://xxxxx.databases.neo4j.io
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=your_neo4j_password
NEO4J_DISABLED=true

# ── Auth (required) ──
NEXTAUTH_SECRET=generate_a_random_32_char_string
NEXTAUTH_URL=http://localhost:3000
```

### 3 · Authenticate with Vertex AI (ADC)

Vertex AI does not use API keys; it uses **Application Default Credentials**.

```bash
gcloud auth login --update-adc
```

```bash
gcloud config set project your-project-id
```

```bash
gcloud auth application-default set-quota-project your-project-id
```

```bash
gcloud services enable aiplatform.googleapis.com
```

> **Servers (e.g. Vercel):** create a service account with `roles/aiplatform.user`, then set `GCP_SA_KEY` to its JSON or `GOOGLE_APPLICATION_CREDENTIALS` to the key file path. Never commit the key.
>
> The Google Cloud free-trial credit applies to Gemini on Vertex AI, not to AI Studio API keys.

### 4 · Run

```bash
npm run dev
```

Open **http://localhost:3000**. For production:

```bash
npm run build && npm start
```

### Model overrides

| Task | Default (Vertex AI) | Fallback | Env override |
|---|---|---|---|
| Planning (workflow design, strategy) | `gemini-3.1-pro-preview` · high thinking | `gemini-3.8-flash` | `GEMINI_REASONING_MODEL` |
| Agents, assistants, editor, graph edits | `gemini-3.6-flash` | `gemini-3.5-flash-lite` | `GEMINI_FLASH_MODEL` |
| Images | `gemini-3.1-flash-image` | `gemini-3-pro-image` | `IMAGE_MODELS` |
| Video | `veo-3.1-fast-generate-001` | `veo-3.1-generate-001` | `VEO_MODELS` |

### Guardrails

- Harassment, hate speech, sexually explicit and dangerous content are blocked at `BLOCK_MEDIUM_AND_ABOVE` (set `SAFETY_THRESHOLD=BLOCK_LOW_AND_ABOVE` for stricter filtering).
- Veo only generates adults (`personGeneration: allow_adult`); filtered videos are reported back.
- Video prompts are sanitised so Veo renders clean footage; captions live on the subtitle track, not in the pixels.
- Blocked requests return **HTTP 422** with `status: "blocked_by_safety"` and are never retried or rerouted.

---

## ✦ Using CreatorAI

1. **Sign up** at `/login`.
2. **Workflows → Create** and describe your content. Paste or upload the script (PDF, Word, text, Markdown) and footage transcript, or start from a quick example.
3. CreatorAI **plans a workflow** of agents on the canvas and explains it in the AI Strategy panel. Move, connect, add or remove agents freely.
4. **Run** the workflow, or run any single agent. Click a node to see its output, full structured result, input and prompt.
5. Open the **Video Studio** from the clip generator to arrange scenes, edit captions, generate Veo clips and export SRT.
6. Open the **Photo Studio** from the thumbnail designer to generate backgrounds, add text, shapes and stickers, and export a PNG.
7. Edit the script in the **AI Editor**; the asset graph updates incrementally and can be explored in 2D or 3D at `/story-graph`.

---

## ✦ API reference

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/creatorai/workflows/generate` | Plan a workflow from a brief (reasoning model) |
| `GET` | `/api/creatorai/workflows/list` | List the user's workflows |
| `POST` | `/api/creatorai/workflows/save` | Save canvas nodes and edges |
| `POST` | `/api/creatorai/workflows/execute` | Run a workflow or a single agent |
| `POST` | `/api/creatorai/workflows/generate-strategy` | Generate and persist the AI Strategy |
| `PATCH` | `/api/creatorai/workflows/clip-edits` | Save edited clip prompts and aspect ratios |
| `PATCH` | `/api/creatorai/workflows/studio` | Save a Video/Photo Studio project on its node |
| `POST` | `/api/creatorai/generate-image` | Generate 1–3 image variants, or edit an image with AI |
| `POST` | `/api/creatorai/upload-image` | Upload an image into the studio |
| `POST` | `/api/creatorai/generate-video` | Render a clip with Veo |
| `GET` | `/api/creatorai/generated-videos` | List rendered clips |
| `POST` | `/api/creatorai/creative-assistant` | Segment, hook, messaging and angle suggestions |
| `POST` | `/api/creatorai/generate-report` | Export a PDF report |
| `GET` `POST` | `/api/assets` · `/api/assets/[id]` | Per-user asset vault |
| `GET` `POST` | `/api/studio/workspace` | Stand-alone image and video studio projects |
| `POST` | `/api/story-graph/ingest` | Build the asset graph from a script or transcript |
| `POST` | `/api/story-graph/edit` | Edit the asset graph with a plain-English instruction |
| `GET` | `/api/story-graph/overview` | Graph data for the 2D/3D explorer |
| `POST` | `/api/script-editor/sync-graph` | Incremental graph sync after a script edit |
| `POST` | `/api/script-editor/agent` · `/correct` | AI script editing and corrections |
| `GET` | `/api/dashboard/stats` | Dashboard KPIs and activity |

---

## ✦ Design system

The whole product shares one design language: a **dark premium stage** for heroes and app chrome, **light editorial sections** for reading, and **Georgia display type** with italic accent emphasis.

<img src="docs/images/landing-cta.png" alt="Make the content. Keep the momentum." width="100%" />

| Token | Light | Dark | Used for |
|---|---|---|---|
| Surface | `#f7f7f5` paper · `#ffffff` cards | `#101114` night · `#17191e` cards | Page and card backgrounds |
| Text | `#18191d` ink · `#62646d` muted (5.6:1) | `#f7f7f5` · `#a3a7b3` muted | Body and secondary text |
| Accent | `#4c5bd4` accent-ink (5.4:1) | `#7c8cff` blue · `#aab4ff` lilac | Links, emphasis, focus rings, selection |
| Success | `#0f7a57` | `#6ae7bd` mint | Complete, live and ready states |
| Lines | `#e2e2df` | `rgba(255,255,255,.09)` | Borders and dividers |
| Type | Georgia (display) · Inter (body) | same | `h1`/`h2` regular weight, tight tracking |

- Tokens live in [`CreatorAI/app/globals.css`](CreatorAI/app/globals.css); the landing page is a 1:1 port in [`CreatorAI/app/landing.css`](CreatorAI/app/landing.css).
- Primary buttons are **white on dark** with a soft blue glow, and **ink on light**, exactly like the landing CTAs.
- Every page, modal and studio is checked for **WCAG AA** text contrast in both themes.
- The light/dark toggle sits in the header; the landing page always uses its dark hero and light editorial sections.

<p align="center"><img src="docs/images/landing-faq.png" alt="FAQ section" width="100%" /></p>

---

## ✦ Project structure

```
BNB26_onlydevfans_Internal_Round/
├── README.md
├── docs/images/                  # Screenshots used in this README
└── CreatorAI/
    ├── app/
    │   ├── page.js · landing.css # Landing page (design prototype port)
    │   ├── globals.css           # Design tokens, light/dark themes
    │   ├── login/ dashboard/ profile/ assistant/
    │   ├── workflows/            # List, create, [id] canvas
    │   ├── studio/[kind]/        # Stand-alone image & video studios
    │   ├── story-graph/          # 2D/3D asset graph explorer
    │   └── api/                  # Route handlers (see API reference)
    ├── components/
    │   ├── AppNav.jsx · Footer.jsx · ThemeToggle.jsx
    │   ├── ui/                   # shadcn/ui primitives, restyled
    │   ├── workflow/             # Canvas, agent nodes, detail modal, AI editor
    │   └── studio/               # VideoStudio, PhotoStudio, PhotoCanvas, AssetVault
    └── lib/
        ├── agents/               # Definitions, colours, executors, graph tools, Neo4j store
        ├── ai-provider.ts        # AI SDK setup, model chain, schemas
        ├── model-config.ts       # Model routing and fallbacks
        ├── genai-client.ts       # Vertex AI / Gemini API client selection
        ├── safety.ts             # Guardrails
        ├── image-generation.ts · video-prompt.js · media-styles.ts
        ├── creatorai.ts          # Workflow planner
        └── models/               # Mongoose schemas
```

---

<div align="center">

### Make the content. *Keep the momentum.*

Built for creators who make more · MIT License

</div>
