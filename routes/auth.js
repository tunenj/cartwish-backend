import express from "express";
import passport from "passport";
import jwt from "jsonwebtoken";



const router = express.Router();

/**
 * GOOGLE LOGIN ROUTE
 */
router.get(
  "/google/callback",
  passport.authenticate("google", {
    session: false,
    failureRedirect: "http://localhost:5173/login",
  }),
  async (req, res) => {
    try {
      const profile = req.user;

      // Find or create user
      const user = await handleOAuthCallback(profile);

      // Generate tokens
      const payload = {
        id: user._id,
        name: user.name,
      };

      const accessToken = jwt.sign(
        payload,
        process.env.ACCESS_TOKEN_KEY,
        { expiresIn: "5m" }
      );

      const refreshToken = jwt.sign(
        payload,
        process.env.REFRESH_TOKEN_KEY,
        { expiresIn: "7d" }
      );

      // Hash and store refresh token
      const bcrypt = (await import("bcrypt")).default;
      const hashedRefresh = await bcrypt.hash(refreshToken, 10);

      user.refreshToken = hashedRefresh;
      await user.save();

      // Set cookie
      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      // Redirect with access token only
      return res.redirect(
        `http://localhost:5173/oauth-success?token=${accessToken}`
      );
    } catch (error) {
      console.error("Google auth error:", error);
      return res.redirect(
        "http://localhost:5173/login?error=auth_failed"
      );
    }
  }
);

export default router;