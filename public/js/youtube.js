(function() {
    const App = window.App = window.App || {};

    /**
     * YouTube Lightbox Functionality
     */
    App.initYouTubeLightbox = function() {
        const lightbox = document.getElementById('youtube-lightbox');
        const player = document.getElementById('youtube-player');
        const closeBtn = document.querySelector('.lightbox-close');
        const backdrop = document.querySelector('.lightbox-backdrop');
        const videoCards = document.querySelectorAll('.youtube-video-card');
        
        if (!lightbox || !player) return;
        
        // Open lightbox when video card is clicked
        // Only attach handlers to cards that have a valid video ID and are not links
        videoCards.forEach(card => {
            // Skip if this card is a link or contains a link (for blog cards, etc.)
            if (card.tagName === 'A' || card.closest('a') || card.querySelector('a')) {
                return; // Don't attach lightbox handler to link cards
            }
            
            const videoId = card.getAttribute('data-video-id');
            // Only attach handler if there's a valid video ID
            if (!videoId || videoId.trim() === '') {
                return;
            }
            
            card.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                const id = this.getAttribute('data-video-id');
                if (id && id.trim() !== '') {
                    openLightbox(id);
                }
            });
        });
        
        // Close lightbox functions
        function closeLightbox() {
            lightbox.classList.remove('active');
            player.src = ''; // Stop the video
            document.body.style.overflow = ''; // Re-enable scroll
        }
        
        // Open lightbox function - only if valid videoId
        function openLightbox(videoId) {
            if (!videoId || videoId.trim() === '') {
                return; // Don't open if no valid video ID
            }
            const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
            player.src = embedUrl;
            lightbox.classList.add('active');
            document.body.style.overflow = 'hidden'; // Disable scroll
        }
        
        // Close button click
        if (closeBtn) {
            closeBtn.addEventListener('click', closeLightbox);
        }
        
        // Backdrop click
        if (backdrop) {
            backdrop.addEventListener('click', closeLightbox);
        }
        
        // ESC key to close
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && lightbox.classList.contains('active')) {
                closeLightbox();
            }
        });
    };

    // Thumbnails are local files (/images/youtube/<id>.webp) and titles come
    // from config.json, so no request goes to YouTube until a video is played.
})();

