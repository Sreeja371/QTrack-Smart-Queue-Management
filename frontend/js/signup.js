document.addEventListener("DOMContentLoaded", () => {
    document.body.classList.add("loaded");

    const togglePassword = document.getElementById("togglePassword");
    const toggleConfirmPassword = document.getElementById("toggleConfirmPassword");

    togglePassword.addEventListener("click", () => {
        const passwordInput = document.getElementById("password");
        passwordInput.type = passwordInput.type === "password" ? "text" : "password";
        togglePassword.classList.toggle("fa-eye-slash");
    });

    toggleConfirmPassword.addEventListener("click", () => {
        const confirmInput = document.getElementById("confirmPassword");
        confirmInput.type = confirmInput.type === "password" ? "text" : "password";
        toggleConfirmPassword.classList.toggle("fa-eye-slash");
    });

    // Create or select message container
    let messageDiv = document.createElement("div");
    messageDiv.style.marginTop = "10px";
    messageDiv.style.color = "red";
    messageDiv.style.fontWeight = "500";

    const formContainer = document.querySelector(".form-container");
    formContainer.appendChild(messageDiv);

    const signupForm = document.getElementById("signupForm");
    signupForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        messageDiv.textContent = "";  // Clear previous messages

        const fullName = document.getElementById("fullname").value.trim();
        const email = document.getElementById("email").value.trim();
        const phone = document.getElementById("phone").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;

        if (!fullName || !email || !phone || !password || !confirmPassword) {
            messageDiv.textContent = "Please fill in all fields.";
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            messageDiv.textContent = "Please enter a valid email address.";
            return;
        }

        if (!/^\d{10,15}$/.test(phone)) {
            messageDiv.textContent = "Phone number must be 10 to 15 digits.";
            return;
        }

        if (password.length < 6) {
            messageDiv.textContent = "Password must be at least 6 characters.";
            return;
        }

        if (password !== confirmPassword) {
            messageDiv.textContent = "Passwords do not match.";
            return;
        }

        try {
            const response = await fetch("/api/auth/register", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ 
                    fullName, 
                    email, 
                    phone, 
                    password
                })
            });

            const result = await response.json();
            if (response.ok) {
                messageDiv.style.color = "green";
                messageDiv.textContent = "Account created successfully! Redirecting to verification...";
                signupForm.reset();

                // Redirect to OTP verification page with user ID and email
                window.location.href = `verifyOtp.html?userId=${result.userId}&email=${encodeURIComponent(email)}`;
            } else {
                messageDiv.style.color = "red";
                messageDiv.textContent = result.message || "Signup failed. Please try again.";
            }
        } catch (err) {
            console.error(err);
            messageDiv.style.color = "red";
            messageDiv.textContent = "An error occurred. Please try again.";
        }
    });
});