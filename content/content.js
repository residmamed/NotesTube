// Listen for messages from the popup or background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getVideoInfo') {
    // Attempt to find the main YouTube video element, fallback to any video
    const video = document.querySelector('.html5-main-video') || document.querySelector('video');

    // Specifically for YouTube, the title is better retrieved from the yt-formatted-string
    let title = document.title;
    const documentTitle = document.title;

    // Check if it's YouTube
    if (window.location.hostname.includes('youtube.com')) {
      const ytTitle = document.querySelector('h1.ytd-watch-metadata yt-formatted-string');
      if (ytTitle) {
        title = ytTitle.innerText;
      } else {
        // Clean up " - YouTube" from title
        title = documentTitle.replace(' - YouTube', '');
      }
    }

    if (video && !isNaN(video.currentTime)) {
      sendResponse({
        success: true,
        title: title,
        currentTime: video.currentTime,
        url: window.location.href.split('&t=')[0], // Clean up timestamp from URL if present
        duration: video.duration
      });
    } else {
      sendResponse({ success: false, message: 'No supported YouTube video found.' });
    }
  } else if (request.action === 'seekVideo') {
    const video = document.querySelector('.html5-main-video') || document.querySelector('video');
    if (video) {
      video.currentTime = request.time;
      // Optionally try to play
      video.play().catch(e => console.log('Autoplay prevented', e));
      sendResponse({ success: true });
    } else {
      sendResponse({ success: false });
    }
  }
  return true; // Indicates async response
});
