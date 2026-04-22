import { useCallback, useRef } from 'react';

export const useCamera = () => {
  const videoRef = useRef(document.createElement('video'));
  const canvasRef = useRef(document.createElement('canvas'));

  const captureImage = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      // Wait a moment for camera to adjust exposure
      await new Promise(resolve => setTimeout(resolve, 800));

      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const base64Data = canvas.toDataURL('image/jpeg').split(',')[1]; // Get pure base64 without prefix

      // Stop tracks
      stream.getTracks().forEach(track => track.stop());

      return base64Data;
    } catch (error) {
      console.error("Camera access failed:", error);
      throw error;
    }
  }, []);

  return { captureImage };
};
