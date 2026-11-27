require("dotenv").config();
const http = require("http");
const app = require("./src/app");
const connectDB = require("./src/config/db");
const { initializeSocket } = require("./src/sockets/interviewSocket");
const { ensureWhistleRunning } = require("./src/services/whistleProcessManager");

// Fail startup immediately if JWT_SECRET is missing or empty
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim() === "") {
    console.error("❌ FATAL: JWT_SECRET environment variable is missing or empty.");
    process.exit(1);
}

const PORT = process.env.PORT || 5000;

// Connect to MongoDB then start server
connectDB().then(() => {
    const server = http.createServer(app);

    // Attach WebSocket server to HTTP server
    initializeSocket(server);

    server.listen(PORT, () => {
        console.log(`\n🚀 Server running on port ${PORT} [${process.env.NODE_ENV}]`);
        console.log(`📡 WebSocket server ready`);
        console.log(`🗄️  MongoDB connected\n`);

        // Automatically launch local AI engine in the background
        ensureWhistleRunning().catch((err) => {
            console.warn(`[Whistle AI] Auto-launch skipped or backgrounded:`, err.message);
        });
    });
}).catch((err) => {
    console.error("❌ Failed to start server:", err.message);
    process.exit(1);
});
