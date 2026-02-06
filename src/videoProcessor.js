export class VideoProcessor {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    // Set internal resolution to 1080x1920 (TikTok/Reels standard)
    this.canvas.width = 1080;
    this.canvas.height = 1920;

    this.video = document.createElement('video');
    this.video.crossOrigin = "anonymous";
    this.video.loop = true;
    this.video.muted = false; // Enable audio so we can capture it and user can hear it

    this.userText = "";
    this.isPlaying = false;
    this.animationFrameId = null;

    // Background blur amount
    this.blurAmount = 40; // px
  }

  loadVideo(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      this.video.src = url;
      this.video.onloadedmetadata = () => {
        resolve();
        this.playPreview();
      };
      this.video.onerror = reject;
    });
  }

  updateText(text) {
    this.userText = text;
  }

  playPreview() {
    if (this.isPlaying) return;
    this.video.play().catch(e => console.error("Autoplay failed:", e)); // robust play
    this.isPlaying = true;
    this.renderLoop();
  }

  stopPreview() {
    this.video.pause();
    this.isPlaying = false;
    cancelAnimationFrame(this.animationFrameId);
  }

  renderLoop() {
    if (!this.isPlaying) return;

    this.drawFrame();

    this.animationFrameId = requestAnimationFrame(() => this.renderLoop());
  }

  drawFrame() {
    const { width, height } = this.canvas;
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;

    // Clear
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, width, height);

    if (vw === 0 || vh === 0) return;

    // 1. Draw Blurred Background (Scale to Cover)
    this.ctx.save();
    const scaleCover = Math.max(width / vw, height / vh);
    const wCover = vw * scaleCover;
    const hCover = vh * scaleCover;
    const xCover = (width - wCover) / 2;
    const yCover = (height - hCover) / 2;

    this.ctx.filter = `blur(${this.blurAmount}px) brightness(0.7)`;
    this.ctx.drawImage(this.video, xCover, yCover, wCover, hCover);
    this.ctx.restore();

    // 2. Draw Foreground Video (Scale to Fit - Contain)
    const scaleFit = Math.min(width / vw, height / vh);
    const wFit = vw * scaleFit;
    const hFit = vh * scaleFit;
    const xFit = (width - wFit) / 2;
    const yFit = (height - hFit) / 2;

    // Shadow for better separation
    this.ctx.save();
    this.ctx.shadowColor = "rgba(0,0,0,0.5)";
    this.ctx.shadowBlur = 20;
    this.ctx.drawImage(this.video, xFit, yFit, wFit, hFit);
    this.ctx.restore();

    // 3. Draw Text
    if (this.userText) {
      // Calculate available top margin height
      const topMarginHeight = yFit;
      this.drawText(topMarginHeight);
    }
  }

  drawText(availableHeight) {
    const text = this.userText;
    const ctx = this.ctx;
    const width = this.canvas.width;

    // Safety check: if available height is too small, don't draw or draw very small
    if (availableHeight < 50) return; // Minimum space requirement

    ctx.save();

    // Text Fit Logic
    let fontSize = 60; // Max font size
    const minFontSize = 20;
    const padding = 20; // Padding inside the top zone
    const maxWidth = width - (padding * 2);
    const maxHeight = availableHeight - (padding * 2);

    let lines = [];
    let lineHeight = 0;

    // Iteratively shrink font size until text fits
    while (fontSize >= minFontSize) {
      ctx.font = `900 ${fontSize}px Inter, sans-serif`;
      lineHeight = fontSize * 1.2;
      lines = this.wrapText(text, fontSize, maxWidth);

      const totalHeight = lines.length * lineHeight;

      if (totalHeight <= maxHeight) {
        break; // Fits!
      }

      fontSize -= 2; // Decrease and try again
    }

    // Centering in the Top Zone
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const startY = (availableHeight - (lines.length * lineHeight)) / 2 + (lineHeight / 2);
    const x = width / 2;

    lines.forEach((line, i) => {
      const y = startY + (i * lineHeight);

      // Stroke
      ctx.strokeStyle = 'black';
      ctx.lineWidth = fontSize * 0.1; // Scale stroke with font
      ctx.lineJoin = 'round';
      ctx.strokeText(line, x, y);

      // Fill
      ctx.fillStyle = 'white';
      ctx.fillText(line, x, y);
    });

    ctx.restore();
  }

  wrapText(text, fontSize, maxWidth) {
    const words = text.split(' ');
    let line = '';
    const lines = [];
    const ctx = this.ctx;

    for (let i = 0; i < words.length; i++) {
      const testLine = line + words[i] + ' ';
      const metrics = ctx.measureText(testLine);
      const testWidth = metrics.width;

      if (testWidth > maxWidth && i > 0) {
        lines.push(line);
        line = words[i] + ' ';
      } else {
        line = testLine;
      }
    }
    lines.push(line);
    return lines;
  }

  startRecording() {
    // Create a media stream from the canvas
    const canvasStream = this.canvas.captureStream(30); // 30 FPS
    const mimeType = 'video/webm; codecs=vp9';

    // Try to get audio stream from video element
    let finalStream = canvasStream;

    // Ensure video is unmuted for recording (should be already, but safety first)
    this.video.muted = false;

    // Capture stream from video to get audio track
    if (this.video.captureStream || this.video.mozCaptureStream) {
      const videoStream = this.video.captureStream ? this.video.captureStream() : this.video.mozCaptureStream();
      const audioTracks = videoStream.getAudioTracks();

      if (audioTracks.length > 0) {
        // Combine canvas video + source audio
        finalStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...audioTracks
        ]);
      }
    }

    // Prepare MediaRecorder
    let selectedMimeType = 'video/mp4; codecs=h264';
    if (!MediaRecorder.isTypeSupported(selectedMimeType)) {
      selectedMimeType = 'video/mp4'; // Try generic mp4
      if (!MediaRecorder.isTypeSupported(selectedMimeType)) {
        selectedMimeType = 'video/webm; codecs=vp9'; // Fallback
      }
    }

    this.mediaRecorder = new MediaRecorder(finalStream, {
      mimeType: MediaRecorder.isTypeSupported(selectedMimeType) ? selectedMimeType : 'video/webm',
      videoBitsPerSecond: 5000000 // 5 Mbps
    });

    this.recordedChunks = [];
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.recordedChunks.push(event.data);
      }
    };

    this.mediaRecorder.start();

    // Restart video to ensure we record from start
    this.video.currentTime = 0;

    // Return a promise that resolves when the video ends
    return new Promise((resolve) => {
      const onEnded = () => {
        if (this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
        this.video.removeEventListener('ended', onEnded);
      };

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        resolve(url);
      };

      // Turn off loop for recording
      this.video.loop = false;
      this.video.addEventListener('ended', onEnded);

      this.video.play();
    });
  }
}
