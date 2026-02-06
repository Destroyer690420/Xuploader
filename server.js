import express from 'express';
import cors from 'cors';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ytDlp from 'yt-dlp-exec';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// Temporary directory for downloads
const TEMP_DIR = path.join(__dirname, 'temp_downloads');
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR);
}

app.post('/api/import', async (req, res) => {
    const { url } = req.body;

    if (!url) {
        return res.status(400).json({ error: 'URL is required' });
    }

    console.log(`Processing URL: ${url}`);
    const timestamp = Date.now();
    const outputPath = path.join(TEMP_DIR, `video_${timestamp}.mp4`);

    try {
        // Download video using yt-dlp
        // We explicitly request mp4 format with best quality that includes audio
        await ytDlp(url, {
            output: outputPath,
            format: 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
            noCheckCertificates: true,
            noPlaylist: true,
        });

        if (fs.existsSync(outputPath)) {
            console.log(`Download successful: ${outputPath}`);
            // Stream the file back to the client
            res.sendFile(outputPath, (err) => {
                if (err) {
                    console.error('Error sending file:', err);
                    if (!res.headersSent) {
                        res.status(500).json({ error: 'Failed to send video file' });
                    }
                }
                // Cleanup: delete the file after sending (or attempt to)
                // Note: fs.unlink might fail if the file is still being streamed, 
                // express's res.sendFile callback is called when the transfer is complete.
                fs.unlink(outputPath, (unlinkErr) => {
                    if (unlinkErr) console.error('Error deleting temp file:', unlinkErr);
                    else console.log('Temp file deleted');
                });
            });
        } else {
            throw new Error('Output file not found after download');
        }

    } catch (error) {
        console.error('Download failed:', error);
        res.status(500).json({
            error: 'Failed to download video',
            details: error.message
        });

        // Cleanup if file was partially created
        if (fs.existsSync(outputPath)) {
            fs.unlinkSync(outputPath);
        }
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
