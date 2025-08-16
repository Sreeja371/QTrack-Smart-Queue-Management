document.addEventListener("DOMContentLoaded", () => {
    const verifyForm = document.getElementById("verifyOtpForm");
    const otpInput = document.getElementById("otp");
    const resendLink = document.getElementById("resendOtp");
    
    // Create message div if it doesn't exist
    let messageDiv = document.querySelector(".otp-message");
    if (!messageDiv) {
        messageDiv = document.createElement("div");
        messageDiv.className = "otp-message";
        verifyForm.appendChild(messageDiv);
    }

    // Get URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    const userId = urlParams.get('userId');
    const purpose = urlParams.get('purpose') || "account_verification";

    // Debug logging
    console.log('UserId from URL:', userId);
    console.log('Purpose:', purpose);

    // Auto-advance OTP input
    otpInput.addEventListener("input", (e) => {
        // Only allow digits, limit to 6 characters
        otpInput.value = otpInput.value.replace(/\D/g, '').slice(0, 6);
    });

    // Handle form submission
    verifyForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        console.log('Form submitted');
        
        const submitBtn = verifyForm.querySelector("button[type='submit']");
        
        // Disable button and show loading state
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Verifying...';
        messageDiv.textContent = "";
        messageDiv.style.backgroundColor = "transparent";

        const otp = otpInput.value.trim();
        
        // Validate OTP format
        if (!/^\d{6}$/.test(otp)) {
            showMessage("Please enter a valid 6-digit OTP", "error");
            resetSubmitButton(submitBtn);
            return;
        }

        // Check if userId exists
        if (!userId) {
            showMessage("Missing user ID. Please try again from the beginning.", "error");
            resetSubmitButton(submitBtn);
            return;
        }

        try {
            console.log('Sending verification request...');
            const response = await fetch("/api/auth/verify-otp", {
                method: "POST",
                headers: { 
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ 
                    userId: userId, 
                    otp: otp, 
                    purpose: purpose 
                })
            });

            console.log('Response status:', response.status);
            const result = await response.json();
            console.log('Response data:', result);
            
            if (response.ok && result.success === true) {
                showMessage("✓ Verification successful! Redirecting...", "success");
                
                // Handle token storage
                if (result.token) {
                    localStorage.setItem('qtrack_token', result.token);
                    console.log('Token stored:', result.token);
                }
                
                // Also check for temp token and move it to permanent storage
                const tempToken = localStorage.getItem('qtrack_temp_token') || 
                                 sessionStorage.getItem('qtrack_temp_token');
                if (tempToken) {
                    localStorage.setItem('qtrack_token', tempToken);
                    localStorage.removeItem('qtrack_temp_token');
                    sessionStorage.removeItem('qtrack_temp_token');
                    console.log('Temp token moved to permanent storage');
                }

                // Set user data if provided
                if (result.user) {
                    localStorage.setItem('qtrack_user', JSON.stringify(result.user));
                    console.log('User data stored:', result.user);
                }

                // Redirect after a short delay
                setTimeout(() => {
                    console.log('Redirecting based on role...');
    
                    const user = result.user;
                    if (user && user.role === 'admin') {
                        window.location.href = window.location.origin + '/adminDashboard.html';
                    }else {
                        window.location.href = window.location.origin + '/userDashboard.html';
                    }
                }, 1500);

            } else {
                // Handle various error scenarios
                const errorMessage = result.message || 
                                   result.error || 
                                   "Invalid OTP. Please try again.";
                showMessage(errorMessage, "error");
                resetSubmitButton(submitBtn);
                
                // Clear the OTP input for retry
                otpInput.value = "";
                otpInput.focus();
            }
        } catch (error) {
            console.error("Verification error:", error);
            showMessage("Network error. Please check your connection and try again.", "error");
            resetSubmitButton(submitBtn);
            
            // Clear the OTP input for retry
            otpInput.value = "";
            otpInput.focus();
        }
    });

    // Handle resend OTP with cooldown
    resendLink.addEventListener("click", async (e) => {
        e.preventDefault();
        
        if (resendLink.classList.contains("disabled")) {
            return;
        }
        
        // Check if userId exists
        if (!userId) {
            showMessage("Missing user ID. Please try again from the beginning.", "error");
            return;
        }
        
        resendLink.classList.add("disabled");
        resendLink.style.opacity = "0.6";
        let countdown = 30;
        
        const timer = setInterval(() => {
            resendLink.textContent = `Resend OTP (${countdown}s)`;
            if (--countdown <= 0) {
                clearInterval(timer);
                resendLink.textContent = "Resend OTP";
                resendLink.classList.remove("disabled");
                resendLink.style.opacity = "1";
            }
        }, 1000);

        try {
            console.log('Resending OTP...');
            const response = await fetch("/api/auth/resend-otp", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ 
                    userId: userId, 
                    purpose: purpose 
                })
            });
            
            const result = await response.json();
            
            if (response.ok && result.success === true) {
                showMessage("OTP resent successfully!", "success");
            } else {
                const errorMessage = result.message || 
                                   result.error || 
                                   "Failed to resend OTP";
                showMessage(errorMessage, "error");
            }
        } catch (error) {
            console.error("Resend error:", error);
            showMessage("Failed to resend OTP. Please try again.", "error");
        }
    });

    // Utility functions
    function showMessage(text, type) {
        messageDiv.textContent = text;
        messageDiv.style.color = type === "error" ? "#e74c3c" : "#27ae60";
        messageDiv.style.margin = "10px 0";
        messageDiv.style.fontWeight = "500";
        messageDiv.style.textAlign = "center";
        messageDiv.style.padding = "10px";
        messageDiv.style.borderRadius = "5px";
        messageDiv.style.backgroundColor = type === "error" ? "#fadbd8" : "#d4edda";
        messageDiv.style.border = type === "error" ? "1px solid #e74c3c" : "1px solid #27ae60";
        
        // Auto-hide success messages after 5 seconds (increased time)
        if (type === "success") {
            setTimeout(() => {
                messageDiv.textContent = "";
                messageDiv.style.backgroundColor = "transparent";
                messageDiv.style.border = "none";
            }, 5000);
        }
    }

    function resetSubmitButton(button) {
        button.disabled = false;
        button.textContent = "Verify";
    }

    // Focus on OTP input when page loads
    setTimeout(() => {
        otpInput.focus();
    }, 100);

    // Prevent form submission on Enter key if OTP is not valid
    otpInput.addEventListener("keypress", (e) => {
        if (e.key === "Enter" && otpInput.value.length !== 6) {
            e.preventDefault();
            showMessage("Please enter a complete 6-digit OTP", "error");
        }
    });
});