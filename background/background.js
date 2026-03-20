chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'openAndSeek') {
        // Try to find an existing tab with this URL
        // We append * because YouTube URLs might change with &t= etc.
        // Instead of querying by full URL + *, let's query without query params for safer matching, 
        // or just let it create a new tab if not an exact match.
        // To keep it simple, just create a new tab for now if they click a note, 
        // or try to match the base URL.

        // For YouTube specifically, it's often easier to just append &t=Xs to the URL, 
        // but our extension handles any video.

        chrome.tabs.query({}, (tabs) => {
            const targetTab = tabs.find(t => t.url && t.url.startsWith(request.url));
            if (targetTab) {
                // Tab exists! Switch to it and seek.
                chrome.tabs.update(targetTab.id, { active: true }, () => {
                    chrome.windows.update(targetTab.windowId, { focused: true });
                    chrome.tabs.sendMessage(targetTab.id, { action: 'seekVideo', time: request.time });
                });
                sendResponse({ success: true, reused: true });
            } else {
                // Create a new tab. For YouTube, we can append the timestamp natively.
                let finalUrl = request.url;
                if (finalUrl.includes('youtube.com/watch') && !finalUrl.includes('&t=')) {
                    finalUrl += `&t=${Math.floor(request.time)}s`;
                }

                chrome.tabs.create({ url: finalUrl }, (newTab) => {
                    // Not YouTube, or we just want to be sure it seeks:
                    if (!finalUrl.includes('&t=')) {
                        chrome.storage.local.set({
                            pendingSeek: { tabId: newTab.id, time: request.time }
                        });
                    }
                    sendResponse({ success: true, reused: false });
                });
            }
        });

        return true; // Keep message channel open
    }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete') {
        chrome.storage.local.get(['pendingSeek'], (result) => {
            if (result.pendingSeek && result.pendingSeek.tabId === tabId) {
                // To ensure content script is ready, we do a short timeout or retry
                setTimeout(() => {
                    chrome.tabs.sendMessage(tabId, { action: 'seekVideo', time: result.pendingSeek.time }, () => {
                        chrome.storage.local.remove('pendingSeek');
                    });
                }, 500); // Give the video player a brief moment to initialize
            }
        });
    }
});
