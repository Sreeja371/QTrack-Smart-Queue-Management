document.addEventListener("DOMContentLoaded", () => {
    document.body.classList.add("loaded");

    const togglePassword = document.getElementById("toggleLoginPassword");
    togglePassword.addEventListener("click", () => {
        const passwordInput = document.getElementById("password");
        passwordInput.type = passwordInput.type === "password" ? "text" : "password";
        togglePassword.classList.toggle("fa-eye-slash");
    });

    // Create or select message container
    let messageDiv = document.createElement("div");
    messageDiv.style.marginTop = "10px";
    messageDiv.style.color = "red";
    messageDiv.style.fontWeight = "500";

    const formContainer = document.querySelector(".form-container");
    formContainer.appendChild(messageDiv);

    const loginForm = document.getElementById("loginForm");
    loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        messageDiv.textContent = ""; // Clear previous messages
        messageDiv.style.color = "red";

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const checkbox = document.querySelector("input[type='checkbox']");
        const rememberMe = checkbox ? checkbox.checked : false;

        if (!email || !password) {
            messageDiv.textContent = "Please enter both email and password.";
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            messageDiv.textContent = "Please enter a valid email address.";
            return;
        }

        try {
            // Add loading state
            const submitButton = document.querySelector("#loginForm button[type='submit']");
            submitButton.disabled = true;
            submitButton.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Logging in...';

            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email, password })
            });

            const result = await response.json();
            console.log("Login response:", result);
            console.log("Status:", response.status);

            submitButton.disabled = false;
            submitButton.textContent = "Login"; // Reset button

            if (response.ok) {
                // Store token (permanent or temporary)
                if (rememberMe) {
                    localStorage.setItem('qtrack_token', result.token);
                } else {
                    sessionStorage.setItem('qtrack_token', result.token);
                }

                // Store user info
                //if (rememberMe) {
                    //localStorage.setItem('qtrack_user', JSON.stringify(result.user));
                //} else {
                    //sessionStorage.setItem('qtrack_user', JSON.stringify(result.user));
               // }
                localStorage.setItem('qtrack_token', result.token); // Always store it here for now
                localStorage.setItem('qtrack_user', JSON.stringify(result.user));



                messageDiv.style.color = "green";
                messageDiv.textContent = "Login successful! Redirecting...";

                setTimeout(() => {
                    if (result.user.role === "admin") {
                        window.location.href = "adminDashboard.html";
                    } else {
                        window.location.href = "userDashboard.html";
                    }
                }, 1500);
            } else {
                messageDiv.textContent = result.message || "Login failed. Please try again.";
            }
        } catch (err) {
            console.error(err);
            document.querySelector("#loginForm button[type='submit']").disabled = false;
            document.querySelector("#loginForm button[type='submit']").textContent = "Login";
            messageDiv.textContent = "An error occurred. Please try again.";
        }
    });
});
