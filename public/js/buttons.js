(function() {
    const App = window.App = window.App || {};

    /**
     * Button interactions
     */
    App.initButtons = function() {
        // Get in touch buttons - open email app
        const ctaButtons = document.querySelectorAll('.btn-get-touch, .footer-button, .cta-button');
        
        ctaButtons.forEach(button => {
            button.addEventListener('click', function(e) {
                e.preventDefault();
                
                // Open default email app with mailto link
                // Use the button's own subject, else name the page the visitor was on
                const pageName = document.title.replace(/\s*\|\s*42 Interactive\s*$/, '');
                const subject = button.dataset.subject || ('Enquiry from ' + pageName);
                window.location.href = 'mailto:hello@42interactive.com' +
                    (subject ? '?subject=' + encodeURIComponent(subject) : '');
            });
        });
        
        // Card hover effects are now handled via CSS (image zoom instead of card lift)
    };
})();

