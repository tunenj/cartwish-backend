import express from "express";
import multer from "multer";
import Category from "../models/Category.js";

const router = express.Router();

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/category");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + "-" + file.originalname);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/gif"];  

  if(allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file type. Only JPEG, JPG, PNG, and GIF are allowed."), false);
  }
}

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

router.post("/", upload.single("icon"), async (req, res) => {
  if(!req.body.name || !req.file) {
    return res.status(400).json({ error: "Name and icon are required" });
  }

  console.log(req.file);

  const newCategory = new Category({
    name: req.body.name,
    image: req.file.filename
  });

  await newCategory.save();

  res.status(201).json({ message: "Category created successfully", category: newCategory });
  
});

router.get("/", async(req, res) => {
  const categories = await Category.find();
  res.json(categories);
})

export default router;