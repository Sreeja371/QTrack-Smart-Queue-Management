// JavaScript for QTrack Landing Page

document.addEventListener('DOMContentLoaded', function() {
    // Login Button Event Listener
    document.getElementById('loginBtn').addEventListener('click', function() {
        // In a real application, this would redirect to a login page or open a modal
        alert('Login functionality would open here. This is just a placeholder for the college project.');
        
        // For a real implementation, you would use:
        // window.location.href = 'login.html';
        // or show a modal:
        // document.getElementById('loginModal').style.display = 'block';
    });
    
    // Sign Up Button Event Listener
    document.getElementById('signupBtn').addEventListener('click', function() {
        // In a real application, this would redirect to a signup page or open a modal
        alert('Sign Up functionality would open here. This is just a placeholder for the college project.');
        
        // For a real implementation, you would use:
        // window.location.href = 'signup.html';
        // or show a modal:
        // document.getElementById('signupModal').style.display = 'block';
    });
    
    // Smooth scrolling for navigation links
    const navLinks = document.querySelectorAll('nav a');
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            
            const targetId = this.getAttribute('href');
            const targetSection = document.querySelector(targetId);
            
            if (targetSection) {
                window.scrollTo({
                    top: targetSection.offsetTop - 80, // Offset for header height
                    behavior: 'smooth'
                });
            }
        });
    });
    
    // Form submission event
    const contactForm = document.querySelector('.contact-form form');
    if (contactForm) {
        contactForm.addEventListener('submit', function(e) {
            e.preventDefault();
            alert('Thank you for your message! This is a placeholder for the form submission in this college project.');
            this.reset();
        });
    }
    
    // CTA buttons in hero section
    const getStartedBtn = document.querySelector('.primary-btn');
    if (getStartedBtn) {
        getStartedBtn.addEventListener('click', function() {
            document.getElementById('signupBtn').click();
        });
    }
    
    const learnMoreBtn = document.querySelector('.secondary-btn');
    if (learnMoreBtn) {
        learnMoreBtn.addEventListener('click', function() {
            const featuresSection = document.querySelector('#features');
            if (featuresSection) {
                window.scrollTo({
                    top: featuresSection.offsetTop - 80,
                    behavior: 'smooth'
                });
            }
        });
    }
    
    // Add hover effect to feature cards for better interaction
    const featureCards = document.querySelectorAll('.feature-card');
    featureCards.forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-10px)';
        });
        
        card.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0)';
        });
    });
    
    // For demonstration purposes: simulate a "loading" state on page load
    window.addEventListener('load', function() {
        setTimeout(function() {
            document.body.classList.add('loaded');
        }, 300);
    });
    
    // Footer year update
    const currentYear = new Date().getFullYear();
    const footerYear = document.querySelector('.footer-bottom p');
    if (footerYear) {
        footerYear.textContent = `© ${currentYear} QTrack. All rights reserved.`;
    }

});