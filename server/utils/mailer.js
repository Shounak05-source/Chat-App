const nodemailer = require('nodemailer');

// Nodemailer transporter — configured from environment variables
// Works with Gmail, Outlook, or any SMTP provider
const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || 'gmail',
  auth: {
    user: process.env.EMAIL_USER,   // your email address
    pass: process.env.EMAIL_PASS,   // app password (not your login password)
  },
});

/**
 * Sends a 6-digit OTP to the given email address.
 * @param {string} toEmail  - recipient email
 * @param {string} otp      - the 6-digit code to send
 */
async function sendOTPEmail(toEmail, otp) {
  const mailOptions = {
    from: `"Convey" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: 'Your Convey verification code',
    // Plain text fallback
    text: `Your verification code is: ${otp}\n\nThis code expires in 10 minutes.`,
    // HTML version
    html: `
      <div style="font-family: sans-serif; max-width: 400px; margin: 0 auto; padding: 2rem;">
        <h2 style="color: #7c6af7; margin-bottom: 0.5rem;">Convey</h2>
        <p style="color: #555;">Your email verification code is:</p>
        <div style="
          font-size: 2.5rem;
          font-weight: 700;
          letter-spacing: 0.3em;
          color: #1a1a1a;
          background: #f4f4f8;
          border-radius: 10px;
          padding: 1rem 1.5rem;
          text-align: center;
          margin: 1.5rem 0;
        ">${otp}</div>
        <p style="color: #888; font-size: 0.85rem;">
          This code expires in <strong>10 minutes</strong>.<br/>
          If you didn't request this, you can safely ignore this email.
        </p>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
}

module.exports = { sendOTPEmail };
