<p align="center">
  <img src="assets/icon.png" alt="yesmate logo" width="96" />
</p>

<h1 align="center">yesmate</h1>

<p align="center">
  <b>Explain your own work clearly, even under pressure.</b><br/>
  <i>A macOS app that helps you communicate clearly on live calls and explain your own work in your own words.</i>
</p>

<p align="center">
  <img alt="platform" src="https://img.shields.io/badge/macOS-13%2B-black?logo=apple" />
  <img alt="app" src="https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white" />
  <img alt="backend" src="https://img.shields.io/badge/Backend-Cloudflare%20Workers-f6821f?logo=cloudflare&logoColor=white" />
  <img alt="status" src="https://img.shields.io/badge/status-beta-e8b46a" />
</p>

<p align="center">
  <img src="assets/yesmate-demo.gif" alt="yesmate on a Mac desktop next to a video call: the other person's question appears in the transcript as they speak, then a suggested answer streams in below it." width="820" />
</p>
<p align="center"><sub>Example call. The question and answer are illustrative.</sub></p>

---

## What it does

yesmate listens to the other side of a Zoom, Teams or Meet call, writes down what they say as they say it, and suggests a short first-person reply you can put in your own words.

1. **Tell it about the call.** Interview, sales, support, meeting, negotiation or general. Add the company, your role, who you're talking to and your background.
2. **Press Start.** It takes the audio your Mac plays and turns it into text while they speak.
3. **Read the suggestion.** When they finish talking, an answer appears. Press Ask for one at any moment.

## Features

| | |
|---|---|
| **Live transcription** | Words show up about a third of a second after they're spoken, and the app knows when the speaker has finished their turn |
| **Six call types** | Each has its own rules: interviews answer the question asked, negotiations hold your floor, support stays inside policy |
| **Three persuasion modes** | Honest, Normal and Strong, with hard limits: no fake employers, degrees or facts about the other side |
| **Private mode** | Turns on at Start. The window is left out of screen sharing and macOS screenshots |
| **No audio drivers** | Reads call audio through ScreenCaptureKit, so headphones and AirPods work |
| **Optional mic** | Off by default. Turn it on and later answers build on what you actually said |
| **Waits for you** | A new answer holds until you've had time to say the current one |
| **Up to 2 Macs** | One account works on two Macs; signing out frees a slot |
| **Nothing stored on the server** | Audio is transcribed and discarded. The last 5 calls stay on your own Mac |

## Screenshots

<p align="center">
  <img src="assets/yesmate-ui.png" alt="The yesmate window beside a video call, showing the question and a suggested answer." width="820" />
</p>
<p align="center">
  <img src="assets/yesmate-settings.png" alt="yesmate Settings: details about the call, used to write answers as you." width="820" />
</p>

## How it's built

```
yesmate (Electron, macOS)  ──HTTPS / WebSocket──►  Cloudflare Worker
  ScreenCaptureKit audio                             auth · plan limits
  live transcript + answers                          live transcription
                                                     answer streaming
                                                     D1 · Paddle billing
```

All provider keys live on the server, so the app never holds an API key.

## Get it

- **Download:** [latest release](https://github.com/priyansh1221/yesmate/releases/latest), one universal `.dmg` for Apple silicon and Intel
- **Free:** 10 minutes of call audio a day. **Pro:** $30 a month for 3 hours a day

The app isn't signed with an Apple developer certificate yet, so the first launch needs **Open Anyway** in System Settings > Privacy & Security.

## Source code

This repo is a showcase and the place for releases. The source is private.

Want a demo, to beta-test, or to work together? → **[LinkedIn](https://linkedin.com/in/priyansh-1221)** or **1.priyannsh@gmail.com**

## Use it fairly

yesmate is not for proctored exams, certification tests or anywhere outside help is against the rules. Check the recording and consent laws where you and the other person are.

---

<p align="center"><sub>Built by Priyansh Patel. Proprietary, all rights reserved.</sub></p>
