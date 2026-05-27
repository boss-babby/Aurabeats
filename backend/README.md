# AuraBeat Backend Proxy

This server acts as a secure bridge between the AuraBeat application and the Telegram Bot API. It now includes a local SQLite database to cache all song metadata and thumbnails for a significantly faster user experience.

---

## ⚠️ Prerequisites

1.  **Node.js**: You must have Node.js installed on your computer. You can download it from [nodejs.org](https://nodejs.org/).
2.  **Telegram Bot**: You need a Telegram bot and its **token**. You can create one by talking to [@BotFather](https://t.me/BotFather) on Telegram.
3.  **Telegram Channel**: You need a public or private channel where you will post your music files.
4.  **Bot as Admin**: Your bot **MUST** be added to your channel as an **administrator** with permission to read messages.
5.  **Gemini API Key**: You need a Gemini API key for the AI features (metadata tagging, art generation, lyrics analysis) to work. You can get one for free from [Google AI Studio](https://aistudio.google.com/app/apikey).

---

## 🚀 How to Run

Follow these steps exactly.

### 1. Create a `.env` file

In this `backend` directory, create a new file named `.env`.

Copy the contents below into your new `.env` file. Then, fill in your actual Bot Token, Channel ID, Gemini API Key, and set a secure password for the admin panel.

**`.env` file contents:**
```
# Get this from @BotFather on Telegram
TELEGRAM_BOT_TOKEN=123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11

# Your public channel username (e.g., @my_music_channel) or private channel ID
TELEGRAM_CHANNEL_ID=@my_music_channel

# Get this from Google AI Studio for the AI features to work
API_KEY=YOUR_GEMINI_API_KEY_HERE

# Secure password for the admin panel (http://localhost:3001/admin)
ADMIN_PASSWORD=your_secure_password_here
```

### 2. Open a Terminal

Open your computer's terminal or command prompt.

### 3. Navigate to this `backend` Directory

Use the `cd` command to move into this `backend` folder.

```bash
# Example: If your project is on the Desktop
cd Desktop/your-project-folder-name/backend
```

### 4. Install Dependencies

Run the following command. It will read the `package.json` file and download the necessary libraries (`express`, `cors`, `dotenv`, `node-fetch`, `node-id3`, `sqlite`, `sqlite3`, `sharp`, `@google/genai`). **This step is crucial.**

```bash
npm install
```

### 5. Start the Server

Now, run this command to start the backend server.

```bash
npm start
```

### 6. Access the Admin Panel

Open your web browser and go to `http://localhost:3001/admin`. Use the password you set in the `.env` file to log in. From here, you can monitor and control the backend processes.

### 7. First Run & Sync

The first time you start the server, it will perform a one-time synchronization with your Telegram channel. You can monitor its progress in the Admin Panel or the terminal. It will fetch all your audio files, extract their metadata, resize their cover art, and save everything into a new file called `aurabeat.db`. This might take a moment if you have many songs.

If you have provided a Gemini API Key, it will also attempt to find metadata for any songs with "Unknown" artists or albums and then perform AI tagging.

Subsequent starts will be much faster.

### 8. Keep it Running!

If successful, you will see messages in your terminal like:

```
AuraBeat Backend is running on http://localhost:3001
Admin panel available at http://localhost:3001/admin
...
```

**You must leave this terminal window open while you use the AuraBeat app.** This server is what powers the Telegram music feature and AI enhancements. You can now use the "Sync" button in the app to load your music.
