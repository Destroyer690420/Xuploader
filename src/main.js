import { VideoProcessor } from './videoProcessor.js';

document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('videoCanvas');
    const uploadInput = document.getElementById('videoUpload');
    const fileNameDisplay = document.getElementById('fileName');
    const captionInput = document.getElementById('captionText');
    const downloadBtn = document.getElementById('downloadBtn');
    const loadingOverlay = document.getElementById('loadingOverlay');
    const statusMessage = document.getElementById('statusMessage');

    // New Elements
    const tabs = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const urlInput = document.getElementById('urlInput');
    const importBtn = document.getElementById('importBtn');

    const processor = new VideoProcessor(canvas);

    // Tab Switching
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            // Remove active class from all
            tabs.forEach(t => t.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            // Add active to clicked
            tab.classList.add('active');
            const targetId = `tab-${tab.dataset.tab}`;
            document.getElementById(targetId).classList.add('active');
        });
    });

    // Import URL Handler
    importBtn.addEventListener('click', async () => {
        const url = urlInput.value.trim();
        if (!url) {
            alert('Please enter a valid URL');
            return;
        }

        loadingOverlay.classList.remove('hidden');
        loadingOverlay.textContent = 'Downloading video...';
        statusMessage.textContent = 'Importing from URL...';
        importBtn.disabled = true;
        downloadBtn.disabled = true;

        try {
            const response = await fetch('http://localhost:3000/api/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url })
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.details || 'Import failed');
            }

            const blob = await response.blob();
            const file = new File([blob], "imported_video.mp4", { type: 'video/mp4' });

            fileNameDisplay.textContent = "Imported Video";

            await processor.loadVideo(file);

            loadingOverlay.classList.add('hidden');
            downloadBtn.disabled = false;
            statusMessage.textContent = 'Video imported successfully!';

        } catch (err) {
            console.error(err);
            alert(`Error: ${err.message}`);
            statusMessage.textContent = 'Import failed.';
            loadingOverlay.classList.add('hidden');
        } finally {
            importBtn.disabled = false;
            loadingOverlay.textContent = 'Processing...'; // Reset text
        }
    });

    // Upload Handler
    uploadInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        fileNameDisplay.textContent = file.name;
        loadingOverlay.classList.remove('hidden');
        downloadBtn.disabled = true;

        try {
            await processor.loadVideo(file);
            loadingOverlay.classList.add('hidden');
            downloadBtn.disabled = false;
            statusMessage.textContent = 'Video loaded. Add your caption!';
        } catch (err) {
            console.error(err);
            statusMessage.textContent = 'Error loading video.';
            loadingOverlay.classList.add('hidden');
        }
    });

    // Caption Handler
    captionInput.addEventListener('input', (e) => {
        processor.updateText(e.target.value);
    });

    // Download Handler
    downloadBtn.addEventListener('click', async () => {
        if (!processor.video.src) return;

        downloadBtn.disabled = true;
        captionInput.disabled = true;
        statusMessage.textContent = 'Recording video... Please wait.';
        loadingOverlay.classList.remove('hidden');
        loadingOverlay.textContent = 'Rendering & Recording...';

        try {
            const url = await processor.startRecording();

            // Create download link
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = `vertical-video-${Date.now()}.mp4`;
            document.body.appendChild(a);
            a.click();

            // Cleanup
            setTimeout(() => {
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }, 100);

            statusMessage.textContent = 'Download ready!';

            // Reset state
            processor.video.loop = true; // Restore loop for preview
            processor.playPreview(); // Resume preview

        } catch (err) {
            console.error('Recording failed:', err);
            statusMessage.textContent = 'Recording failed.';
        } finally {
            downloadBtn.disabled = false;
            captionInput.disabled = false;
            loadingOverlay.classList.add('hidden');
            loadingOverlay.textContent = 'Processing...';
        }
    });
});
