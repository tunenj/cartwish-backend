import express from "express";
import User from "../models/users.js";
import bcrypt from "bcrypt";
import Joi from "joi";
import jwt from "jsonwebtoken";
import authMiddleware from "../middleware/auth.js";

const router = express.Router();

/**
 * VALIDATION SCHEMA
 */
const createUserSchema = Joi.object({
  name: Joi.string().min(3).max(30).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
  deliveryAddress: Joi.string().min(5).max(100).required(),
});

/**
 * TOKEN GENERATOR (Helper function)
 */
const generateTokens = (user) => {
  const payload = {
    id: user._id,
    name: user.name,
  };

  const accessToken = jwt.sign(payload, process.env.ACCESS_TOKEN_KEY, {
    expiresIn: "5m",
  });

  const refreshToken = jwt.sign(payload, process.env.REFRESH_TOKEN_KEY, {
    expiresIn: "7d",
  });

  return { accessToken, refreshToken };
};

/**
 * SET REFRESH COOKIE (Helper function)
 */
const setRefreshCookie = (res, refreshToken) => {
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

/**
 * REMOVE PASSWORD FROM RESPONSE (Helper function)
 */
const sanitizeUser = (user) => {
  const { password: _, ...rest } = user.toObject();
  return rest;
};

/**
 * REGISTER
 */
router.post("/register", async (req, res) => {
  try {
    const userData = req.body;

    // Validate input
    const { error } = createUserSchema.validate(userData);
    if (error) {
      return res.status(400).json({ message: error.details[0].message });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: userData.email });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    // Hash password
    const hashedPass = await bcrypt.hash(userData.password, 10);

    // Create new user
    const newUser = new User({
      ...userData,
      password: hashedPass,
    });

    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(newUser);

    // Hash and store refresh token
    const hashedRefresh = await bcrypt.hash(refreshToken, 10);
    newUser.refreshToken = hashedRefresh;

    // Save user to database (ONLY ONCE)
    await newUser.save();

    // Set refresh token cookie
    setRefreshCookie(res, refreshToken);

    return res.status(201).json({
      message: "User created successfully",
      user: sanitizeUser(newUser),
      accessToken,
    });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ message: "Server error" });
  }
});

/**
 * LOGIN
 */
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    // Compare passwords
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(user);

    // Hash and store new refresh token
    const newHashedRefreshToken = await bcrypt.hash(refreshToken, 10);
    user.refreshToken = newHashedRefreshToken;
    await user.save();

    // Set refresh token cookie
    setRefreshCookie(res, refreshToken);

    return res.json({
      message: "Login successful",
      user: sanitizeUser(user),
      accessToken,
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ message: "Server error" });
  }
});

/**
 * REFRESH TOKEN
 */
router.post("/refresh", async (req, res) => {
  try {
    const token = req.cookies?.refreshToken;

    if (!token) {
      return res.status(401).json({ message: "No refresh token provided" });
    }

    // Verify token signature
    const decoded = jwt.verify(token, process.env.REFRESH_TOKEN_KEY);

    // Find user and verify stored token
    const user = await User.findById(decoded.id);
    if (!user || !user.refreshToken) {
      return res.status(403).json({ message: "Invalid refresh token" });
    }

    // Compare token with stored hashed token
    const isValid = await bcrypt.compare(token, user.refreshToken);
    if (!isValid) {
      return res.status(403).json({ message: "Invalid refresh token" });
    }

    // Generate new access token
    const accessToken = jwt.sign(
      { id: user._id, name: user.name },
      process.env.ACCESS_TOKEN_KEY,
      { expiresIn: "5m" }
    );

    return res.json({ accessToken });
  } catch (err) {
    console.error("Refresh token error:", err);
    return res.status(403).json({ message: "Invalid refresh token" });
  }
});

/**
 * LOGOUT
 */
router.post("/logout", (req, res) => {
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return res.json({ message: "Logged out successfully" });
});

/**
 * GET AUTHENTICATED USER
 */
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password -refreshToken");

    return res.json({
      message: "Authenticated user retrieved",
      user,
    });
  } catch (err) {
    console.error("Get user error:", err);
    return res.status(500).json({ message: "Server error" });
  }
});

export default router;