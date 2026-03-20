document.addEventListener('DOMContentLoaded', () => {
    const activeVideoSection = document.getElementById('active-video-section');
    const videoTitleEl = document.getElementById('video-title');
    const noteInput = document.getElementById('note-input');
    const saveNoteBtn = document.getElementById('save-note-btn');
    const currentTimeBadge = document.getElementById('current-time-badge');
    const notesListEl = document.getElementById('notes-list');
    const collectionsGridEl = document.getElementById('collections-grid');
    const backBtn = document.getElementById('back-btn');

    if (backBtn) {
        backBtn.addEventListener('click', () => {
            loadNotes();
        });
    }

    let currentVideoData = null;

    function getYouTubeId(url) {
        try {
            const urlObj = new URL(url);
            if (urlObj.hostname.includes('youtube.com')) {
                return urlObj.searchParams.get('v');
            } else if (urlObj.hostname.includes('youtu.be')) {
                return urlObj.pathname.slice(1);
            }
        } catch (e) {}
        return null;
    }

    // Helper: Format seconds to HH:MM:SS / MM:SS
    function formatTime(seconds) {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        if (h > 0) {
            return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        }
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    // Load available notes
    function loadNotes() {
        chrome.storage.local.get(['videoNotes'], (result) => {
            const videoNotes = result.videoNotes || {};
            const videoUrls = Object.keys(videoNotes);

            if (videoUrls.length === 0) {
                if (collectionsGridEl) collectionsGridEl.classList.add('hidden');
                if (notesListEl) notesListEl.classList.remove('hidden');
                if (backBtn) backBtn.classList.add('hidden');
                return;
            }

            if (collectionsGridEl) {
                collectionsGridEl.innerHTML = '';
                collectionsGridEl.classList.remove('hidden');
            }
            if (notesListEl) notesListEl.classList.add('hidden');
            if (backBtn) backBtn.classList.add('hidden');
            
            if (currentVideoData && activeVideoSection) {
                activeVideoSection.classList.remove('hidden');
            }

            videoUrls.forEach((url) => {
                const groupData = videoNotes[url];
                if (!groupData.notes || groupData.notes.length === 0) return;

                const card = document.createElement('div');
                card.className = 'collection-card';
                
                const videoId = getYouTubeId(url);
                let thumbUrl = `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=128`;
                if (videoId) {
                    thumbUrl = `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
                }
                
                card.innerHTML = `
                    <img class="collection-thumb" src="${thumbUrl}" alt="Thumbnail">
                    <div class="collection-info">
                        <div class="collection-title" title="${groupData.title}">${groupData.title}</div>
                    </div>
                `;
                
                card.addEventListener('click', () => {
                    showNotesForVideo(url, groupData);
                });
                
                if (collectionsGridEl) collectionsGridEl.appendChild(card);
            });
        });
    }

    function showNotesForVideo(url, groupData) {
        if (collectionsGridEl) collectionsGridEl.classList.add('hidden');
        if (notesListEl) notesListEl.classList.remove('hidden');
        if (backBtn) backBtn.classList.remove('hidden');
        
        if (notesListEl) notesListEl.innerHTML = '';
        
        const groupEl = document.createElement('div');
        groupEl.className = 'video-group card';

        const headerEl = document.createElement('div');
        headerEl.className = 'video-group-header';

        const iconPath = `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=32`;

        headerEl.innerHTML = `
            <img src="${iconPath}" class="video-domain-icon" alt="icon">
            <span class="video-group-title" title="${groupData.title}">${groupData.title}</span>
        `;
        groupEl.appendChild(headerEl);

        // Sort notes by time
        const sortedNotes = groupData.notes.sort((a, b) => a.time - b.time);

        sortedNotes.forEach(note => {
            const noteEl = document.createElement('div');
            noteEl.className = 'note-item';
            noteEl.innerHTML = `
                <span class="note-time">${formatTime(note.time)}</span>
                <p class="note-text">${note.text}</p>
            `;

            noteEl.addEventListener('click', () => {
                chrome.runtime.sendMessage({
                    action: 'openAndSeek',
                    url: url,
                    time: note.time
                });
            });

            groupEl.appendChild(noteEl);
        });

        if (notesListEl) notesListEl.appendChild(groupEl);
    }

    // Ping active tab to get video
    function queryActiveVideo() {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (!tabs || tabs.length === 0) return;
            const currentTab = tabs[0];

            const handleResponse = (response) => {
                if (response && response.success) {
                    currentVideoData = response;
                    currentVideoData.origUrl = response.url;

                    activeVideoSection.classList.remove('hidden');
                    videoTitleEl.textContent = response.title;
                    currentTimeBadge.textContent = formatTime(response.currentTime);
                } else if (response && !response.success) {
                    // Try to explicitly update the UI to show they need to open a video
                    // but the empty state handles that currently by keeping it hidden.
                }
            };

            chrome.tabs.sendMessage(currentTab.id, { action: 'getVideoInfo' }, (response) => {
                // If it fails, we ignore it (content script not there, etc)
                if (chrome.runtime.lastError) {
                    if (currentTab.url && currentTab.url.includes('youtube.com')) {
                        // Dynamically inject script since extension was newly loaded
                        chrome.scripting.executeScript({
                            target: { tabId: currentTab.id },
                            files: ['content/content.js']
                        }).then(() => {
                            chrome.tabs.sendMessage(currentTab.id, { action: 'getVideoInfo' }, handleResponse);
                        }).catch(e => console.log('Injection failed:', e));
                    }
                    return;
                }
                handleResponse(response);
            });
        });
    }

    // Keep querying time lightly (every 1s) to update timestamp badge if playing
    setInterval(() => {
        if (!currentVideoData) return;
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (!tabs || tabs.length === 0) return;
            chrome.tabs.sendMessage(tabs[0].id, { action: 'getVideoInfo' }, (response) => {
                if (!chrome.runtime.lastError && response && response.success) {
                    currentVideoData.currentTime = response.currentTime;
                    currentTimeBadge.textContent = formatTime(response.currentTime);
                }
            });
        });
    }, 1000);

    // Save Note Handler
    saveNoteBtn.addEventListener('click', () => {
        const text = noteInput.value.trim();
        if (!text || !currentVideoData) return;

        const time = currentVideoData.currentTime;
        const url = currentVideoData.origUrl;
        const title = currentVideoData.title;

        chrome.storage.local.get(['videoNotes'], (result) => {
            let videoNotes = result.videoNotes || {};

            if (!videoNotes[url]) {
                videoNotes[url] = { title: title, notes: [] };
            }

            videoNotes[url].notes.push({
                text: text,
                time: time,
                id: Date.now().toString()
            });

            chrome.storage.local.set({ videoNotes }, () => {
                noteInput.value = '';
                loadNotes();
                // Button confirmation animation
                const originalText = saveNoteBtn.innerHTML;
                saveNoteBtn.innerHTML = 'Saved! ✓';
                saveNoteBtn.style.background = 'var(--pulse-color)';
                setTimeout(() => {
                    saveNoteBtn.innerHTML = originalText;
                    saveNoteBtn.style.background = '';
                }, 1500);
            });
        });
    });

    // Execute on start
    queryActiveVideo();
    loadNotes();
});
