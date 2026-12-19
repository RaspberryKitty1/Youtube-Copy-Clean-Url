// Create context menu item
chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
        id: 'copy-clean-link',
        title: 'Copy Clean YouTube Link',
        contexts: ['link'],
        documentUrlPatterns: ['*://*/*'],
        targetUrlPatterns: [
            '*://www.youtube.com/*',
            '*://m.youtube.com/*',
            '*://youtu.be/*'
        ]
    }, () => {
        if (chrome.runtime.lastError) {
            console.error('Context menu creation failed:', chrome.runtime.lastError);
        }
    });
});

function extractVideoId(urlObj) {
    const v = urlObj.searchParams.get('v');
    if (v) return v;

    if (urlObj.hostname === 'youtu.be') {
        const id = urlObj.pathname.replace(/^\/+/, '').split('/')[0];
        return id || null;
    }

    const shortsMatch = urlObj.pathname.match(/^\/shorts\/([^/?#]+)/);
    if (shortsMatch) return shortsMatch[1];

    return null;
}

function normalizeTimestamp(raw) {
    if (!raw) return null;
    return /^\d+$/.test(raw) ? `${raw}s` : raw;
}

// Function to clean YouTube URL based on user settings
function cleanYouTubeUrl(url, settings) {
    let urlObj;
    try {
        urlObj = new URL(url);
    } catch {
        return null;
    }

    const videoId = extractVideoId(urlObj);
    if (!videoId) return null;

    const includeTimestamp = settings.includeTimestamp ?? true;
    const includePlaylist = settings.includePlaylist ?? true;
    const shortenLink = settings.shortenLink ?? true;

    const timestamp = urlObj.searchParams.get('t') || urlObj.searchParams.get('start');
    const playlistId = urlObj.searchParams.get('list');
    const playlistIndex = urlObj.searchParams.get('index');

    const normTs = normalizeTimestamp(timestamp);

    if (shortenLink) {
        let cleanedUrl = `https://youtu.be/${videoId}`;
        if (includeTimestamp && normTs) {
            cleanedUrl += `?t=${encodeURIComponent(normTs)}`;
        }
        return cleanedUrl;
    }

    const params = new URLSearchParams({ v: videoId });
    if (includeTimestamp && normTs) {
        params.set('t', normTs);
    }
    if (includePlaylist && playlistId) {
        params.set('list', playlistId);
        if (playlistIndex) {
            params.set('index', playlistIndex);
        }
    }
    return `https://www.youtube.com/watch?${params.toString()}`;
}

// Handle context menu click
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== 'copy-clean-link' || !info.linkUrl) return;
    if (!tab || typeof tab.id !== 'number') return;

    chrome.storage.sync.get(['includeTimestamp', 'includePlaylist', 'shortenLink'], (settings) => {
        const cleanUrl = cleanYouTubeUrl(info.linkUrl, settings);
        if (!cleanUrl) {
            console.error('Could not parse YouTube video ID from:', info.linkUrl);
            return;
        }

        // Try existing content script first; inject + copy via scripting if not present
        chrome.tabs.sendMessage(tab.id, { action: 'copyUrl', cleanUrl }, () => {
            if (!chrome.runtime.lastError) return;

            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: (originalUrl, urlToCopy) => {
                    console.log(
                        '%c[Youtube Link Cleaner] %cOriginal URL: %c' + originalUrl,
                        'color: pink', 'color: red; font-weight: bold;', 'color: white;'
                    );
                    console.log(
                        '%c[Youtube Link Cleaner] %cCleaned URL: %c' + urlToCopy,
                        'color: pink', 'color: green; font-weight: bold;', 'color: white;'
                    );

                    if (navigator.clipboard?.writeText) {
                        navigator.clipboard.writeText(urlToCopy).catch(() => {
                            const ta = document.createElement('textarea');
                            ta.value = urlToCopy;
                            ta.style.position = 'fixed';
                            ta.style.opacity = '0';
                            document.body.appendChild(ta);
                            ta.select();
                            document.execCommand('copy');
                            ta.remove();
                        });
                    }
                },
                args: [info.linkUrl, cleanUrl]
            }).catch((err) => {
                console.error('Failed to copy via scripting:', err);
            });
        });
    });
});