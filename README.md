<h1 align="center">yesmate 🫡</h1>

<p align="center">
  <b>I built the thing interviewers are afraid of.</b><br/>
  <i>A real-time AI co-pilot that whispers the perfect answer into your screen — while staying invisible to theirs.</i>
</p>

<p align="center">
  <img alt="platform" src="https://img.shields.io/badge/macOS-13%2B-black?logo=apple" />
  <img alt="stack" src="https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white" />
  <img alt="ai" src="https://img.shields.io/badge/LLM-Groq%20%E2%9A%A1-orange" />
  <img alt="whisper" src="https://img.shields.io/badge/Transcription-Whisper--v3--turbo-6f42c1" />
  <img alt="status" src="https://img.shields.io/badge/status-works%20on%20my%20machine%20%F0%9F%94%A5-brightgreen" />
  <img alt="price" src="https://img.shields.io/badge/cost-%240.00-success" />
</p>

---

## 🎬 The 10-second pitch

You're in a live interview.
The recruiter asks: *"Walk me through a time you shipped a production ML system under pressure."*

Before your brain finishes parsing the question, **yesmate** has already:

1. Heard it through your laptop speakers.
2. Transcribed it locally.
3. Streamed a ready-to-say, first-person answer — using **your actual resume** — onto your screen.
4. Made sure the interviewer's screen-share recording shows **a blank desktop where the app should be**.

You read it. You sound calm, prepared, *you*. You get the offer.

> ParakeetAI charges **\$40/month** for this. I built it in a weekend and it costs **\$0**.

---

## 🧠 What makes it different

Most "AI assistant" apps are ChatGPT with extra steps. This one is engineered for the specific physics of a live call:

- ⚡ **Sub-second time-to-first-token.** Streams answers as they're generated. You're reading word 3 while the model is still thinking word 15.
- 🎭 **Roleplays as you, not as an assistant.** No "Great question! Introducing oneself typically involves…" nonsense. It speaks in first person. Contractions. Natural cadence.
- 🧬 **Resume-aware with a persuasion dial.** Off / Normal / Strong. On Strong it'll embellish *within the halo of your real experience*. It will never invent a fake employer.
- 🥷 **Screen-share invisible.** The window literally does not exist to Zoom, Teams, Meet, QuickTime, or macOS screenshots. Verified.
- 🎧 **No virtual audio drivers.** No BlackHole, no Aggregate Devices, no speaker hijacking. Hooks straight into **ScreenCaptureKit**.
- 🧾 **Survives a 2-hour interview on a free API plan.** I compressed the prompts until it fits.

---

## ✨ The feature set

| | |
|---|---|
| 🎤 **Native system audio** | ScreenCaptureKit loopback — no kernel extensions, no drivers |
| 🗣️ **Real-time transcription** | Groq Whisper-v3-turbo or local whisper.cpp |
| 🤖 **Streaming LLM replies** | Groq llama-3.1-8b → 70B fallback on rate-limit |
| 🧠 **Resume + company context** | Injected every call, capped for token efficiency |
| 🎚️ **Persuasion modes** | Strict facts / confident / strong (opt-in) with hard ethical floors |
| 🫥 **Private mode** | Invisible to screen-share and screenshots |
| ⏱️ **Smart auto-fire** | Waits for end-of-utterance, refuses to fire on noise |
| 📌 **Sticky answers** | Last good reply stays on screen until the next real one arrives |
| 🔁 **Source modes** | Auto / Direct / Mic-only / Sys-only with one-click speaker swap |
| 🧹 **Hallucination filter** | Drops Whisper's junk (`"..."`, `"[Music]"`, `"thanks for watching"`) |
| 🏠 **100% local mode** | Ollama + whisper.cpp = zero cloud, zero telemetry |
| 📦 **Real macOS app** | Packaged .dmg, installs to /Applications, launches from Spotlight |

---

## 🏗️ Under the hood

A lot of unglamorous engineering went into making this feel magical:

- An **AudioWorklet** chopping PCM into 4-second chunks with RMS energy metering.
- A **cross-channel energy arbiter** to stop the user's voice from getting labeled as the interviewer's.
- A **question detector** (regex + utterance length + punctuation + "new them since last fire" gate) so background noise never wipes a good answer.
- A **model fallback chain** that silently upgrades to the bigger model when the small one rate-limits.
- A **prompt-compression pass** that cut per-call tokens ~60% without hurting answer quality.
- A **setContentProtection** trick that makes the Electron window a ghost to the compositor.

*Full build log and architecture notes are in my private docs — ping me if you want a walkthrough.*

---

## 📸 In action

> *(screenshots / demo GIF coming soon)*

```
┌──────────────────────────────────────────────────┐
│ ● yesmate                                ⚙ – ×   │
│ [Interview ▾] [ Start ] [ Ask ] [⇄] [sys-only ▾] │
├──────────────────────────────────────────────────┤
│ Transcript                                       │
│ Hey Priyansh, tell me about a time you shipped a │
│ real-time ML system under pressure.              │
├──────────────────────────────────────────────────┤
│ Suggestion                       streaming...    │
│ Yeah, so Chitr is probably the best example. I   │
│ built it as a real-time CCTV loss-prevention     │
│ platform — VideoMAE plus SlowFast R101, running  │
│ per-person through YOLOv8. The interesting bit   │
│ is the two-stage inference: instant pose-based   │
│ scoring under half a second, then asynchronously │
│ upgraded to the full VideoMAE score. We hit      │
│ 0.941 ROC-AUC at a 2.7% false-alarm rate on      │
│ real footage...                                  │
└──────────────────────────────────────────────────┘
```

---

## 🎯 Who I built this for

- **Engineers** who know the material but freeze under pressure.
- **Non-native English speakers** who want a natural phrasing safety net.
- **Remote candidates** grinding 5 loops a week and running out of mental cache.
- **SDRs, support agents, PMs** who live on back-to-back calls and need a second brain.

Not a cheat code. A prompter.

---

## 🔒 Not open source (yet)

This repo is a **showcase**, not a distribution. The source isn't published — I'm keeping it private while I decide whether to ship it as a product or open it up.

If you want to:

- 🤝 **Collaborate** on a real productized version
- 💼 **Hire me** to build something like this for your team
- 👀 **See a live demo**
- 🧪 **Beta-test** the next version

→ **DM me on [LinkedIn](https://linkedin.com/in/priyansh-1221)** or email **1.priyannsh@gmail.com**.

---

## 🧰 Stack

`Electron` · `Node.js` · `Web Audio API` · `AudioWorklet` · `macOS ScreenCaptureKit` · `Groq` · `OpenAI SDK` · `Whisper-v3-turbo` · `whisper.cpp` · `Ollama` · `electron-builder` · `electron-store`

---

## 👤 Built by

**Priyansh Patel** — AI engineer, MSc AI (Distinction, London Met).
Currently shipping agentic AI at Labelbox, prompt-engineering frameworks at Outlier, and Chitr (real-time CCTV loss-prevention at 93% accuracy).

- 🌐 [linkedin.com/in/priyansh-1221](https://linkedin.com/in/priyansh-1221)
- ✉️ 1.priyannsh@gmail.com
- 🛠️ Based in Surat, India — building remote with teams worldwide.

---

<p align="center">
  <sub>If this made you smile — or slightly worried about your next interview — a ⭐ is appreciated.</sub>
</p>
