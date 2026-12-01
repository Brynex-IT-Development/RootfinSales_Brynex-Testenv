import express from "express";
import { getItemCategories, createItemCategory } from "../controllers/ItemCategoryController.js";

const router = express.Router();

router
  .route("/shoe-sales/item-categories")
  .get(getItemCategories)
  .post(createItemCategory);

export default router;
