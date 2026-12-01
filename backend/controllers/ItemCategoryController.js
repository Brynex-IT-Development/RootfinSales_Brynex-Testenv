import ItemCategory from "../model/ItemCategory.js";

// Built-in categories. Sales invoices and inventory reports rely on these values,
// so they are always offered even if they were never saved to the collection.
const DEFAULT_CATEGORIES = [
  { value: "shoe", label: "Shoe" },
  { value: "shirt", label: "Shirt" },
  { value: "other", label: "Other" },
];

// "all" is the "no filter" value in the inventory report category filters.
const RESERVED_NAMES = new Set(["all"]);

const toLabel = (doc) =>
  doc.displayName || doc.name.charAt(0).toUpperCase() + doc.name.slice(1);

const formatCategory = (doc) => ({
  _id: doc._id,
  value: doc.name,
  label: toLabel(doc),
  isActive: doc.isActive,
});

// Get item categories (built-in + custom)
export const getItemCategories = async (req, res) => {
  try {
    const { isActive } = req.query;
    const query = {};
    if (isActive !== undefined) {
      query.isActive = isActive === "true";
    }

    const docs = await ItemCategory.find(query)
      .sort({ name: 1 })
      .select("name displayName isActive");

    const byValue = new Map(DEFAULT_CATEGORIES.map((c) => [c.value, { ...c, isActive: true }]));
    docs.forEach((doc) => {
      if (!byValue.has(doc.name)) {
        byValue.set(doc.name, formatCategory(doc));
      }
    });

    const categories = [...byValue.values()].sort((a, b) => a.label.localeCompare(b.label));
    return res.status(200).json(categories);
  } catch (error) {
    console.error("Error fetching item categories:", error);
    return res.status(500).json({ message: "Failed to fetch item categories." });
  }
};

// Create a new item category
export const createItemCategory = async (req, res) => {
  try {
    const { name } = req.body;
    const createdBy = req.body.createdBy || req.headers["x-user-name"] || "System";

    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Category name is required." });
    }

    const normalizedName = name.trim().toLowerCase();

    if (RESERVED_NAMES.has(normalizedName)) {
      return res.status(400).json({ message: `"${name.trim()}" cannot be used as a category name.` });
    }

    const builtIn = DEFAULT_CATEGORIES.find((c) => c.value === normalizedName);
    if (builtIn) {
      return res.status(200).json({ ...builtIn, isActive: true, message: "Category already exists." });
    }

    const existing = await ItemCategory.findOne({ name: normalizedName });
    if (existing) {
      if (!existing.isActive) {
        existing.isActive = true;
        existing.updatedBy = createdBy;
        await existing.save();
        return res.status(200).json({ ...formatCategory(existing), message: "Category reactivated." });
      }
      return res.status(200).json({ ...formatCategory(existing), message: "Category already exists." });
    }

    const category = await ItemCategory.create({
      name: normalizedName,
      displayName: name.trim(),
      createdBy,
      updatedBy: createdBy,
    });

    return res.status(201).json({ ...formatCategory(category), message: "Category created successfully." });
  } catch (error) {
    console.error("Error creating item category:", error);
    if (error.code === 11000) {
      return res.status(400).json({ message: "Category already exists." });
    }
    return res.status(500).json({ message: "Failed to create item category." });
  }
};
