import Bill from "../model/Bill.js";
import ShoeItem from "../model/ShoeItem.js";
import ItemGroup from "../model/ItemGroup.js";
import Vendor from "../model/Vendor.js";
import mongoose from "mongoose";
import { logVendorActivity, getOriginatorName } from "../utils/vendorHistoryLogger.js";
import { updateMonthlyStockForPurchase } from "../utils/monthlyStockTracking.js";
import { getStores, isWarehouseStore, mapLocNameToWarehouse, sameStore, storeName as resolveStoreName } from "../utils/storeResolver.js";
import { isAdminUserId } from "../utils/adminUsers.js";
import { sendBillsEmail, isEmailConfigured } from "../utils/emailService.js";

// Same store? (backend Store collection; ignores case/spacing)
const matchesWarehouse = (itemWarehouse, targetWarehouse) => sameStore(itemWarehouse, targetWarehouse);

// Helper function to add stock for items in bills (similar to purchase receive)
const addItemStock = async (itemIdValue, quantity, warehouseName, itemName = null, itemGroupId = null, itemSku = null, itemMeta = null) => {
  // Use default warehouse if not provided
  const targetWarehouse = warehouseName?.trim() || "Warehouse";
  console.log(`📦 addItemStock: targetWarehouse="${targetWarehouse}", qty=${quantity}, itemName="${itemName}"`);
  
  // Helper function to update warehouse stock (add)
  const updateWarehouseStock = (warehouseStocks, qty, targetWarehouse) => {
    if (!warehouseStocks || warehouseStocks.length === 0) {
      console.log(`   Creating new warehouse stock entry for "${targetWarehouse}"`);
      return [{
        warehouse: targetWarehouse,
        openingStock: 0,
        openingStockValue: 0,
        stockOnHand: qty,
        committedStock: 0,
        availableForSale: qty,
        physicalOpeningStock: 0,
        physicalStockOnHand: qty,
        physicalCommittedStock: 0,
        physicalAvailableForSale: qty,
      }];
    }
    
    // Use flexible matching to find warehouse stock
    let warehouseStock = warehouseStocks.find(ws => 
      matchesWarehouse(ws.warehouse, targetWarehouse)
    );
    
    if (!warehouseStock) {
      console.log(`   Warehouse "${targetWarehouse}" not found, creating new entry`);
      warehouseStock = {
        warehouse: targetWarehouse,
        openingStock: 0,
        openingStockValue: 0,
        stockOnHand: 0,
        committedStock: 0,
        availableForSale: 0,
        physicalOpeningStock: 0,
        physicalStockOnHand: 0,
        physicalCommittedStock: 0,
        physicalAvailableForSale: 0,
      };
      warehouseStocks.push(warehouseStock);
    } else {
      console.log(`   ✅ Found existing warehouse stock for "${warehouseStock.warehouse}" (matched with "${targetWarehouse}")`);
    }
    
    const currentStockOnHand = parseFloat(warehouseStock.stockOnHand) || 0;
    const currentAvailableForSale = parseFloat(warehouseStock.availableForSale) || 0;
    const currentPhysicalStockOnHand = parseFloat(warehouseStock.physicalStockOnHand) || 0;
    const currentPhysicalAvailableForSale = parseFloat(warehouseStock.physicalAvailableForSale) || 0;
    
    warehouseStock.warehouse = targetWarehouse; // Normalize to target warehouse name
    
    // Add stock (bill increases inventory)
    warehouseStock.stockOnHand = currentStockOnHand + qty;
    warehouseStock.availableForSale = currentAvailableForSale + qty;
    warehouseStock.physicalStockOnHand = currentPhysicalStockOnHand + qty;
    warehouseStock.physicalAvailableForSale = currentPhysicalAvailableForSale + qty;
    
    console.log(`   ✅ Added ${qty} to stock: ${currentStockOnHand} -> ${warehouseStock.stockOnHand}`);
    
    return warehouseStocks;
  };
  
  // PRIORITY: If itemGroupId is provided, prioritize group item search (even if itemId is also provided)
  // This is because items from groups should be updated in the group, not as standalone items
  if (itemGroupId && itemName) {
    console.log(`   🔍 itemGroupId provided (${itemGroupId}), prioritizing group item search...`);
    const nameBasedResult = await addItemStockByName(itemGroupId, itemName, quantity, targetWarehouse, itemSku);
    if (nameBasedResult.success) {
      console.log(`   ✅ Successfully updated stock in group item`);
      return nameBasedResult;
    } else {
      console.log(`   ⚠️ Group item search failed: ${nameBasedResult.message}, trying standalone item search...`);
    }
  }
  
  // If itemId is null but we have itemGroupId and itemName, use name-based search
  if ((!itemIdValue || itemIdValue === null || itemIdValue === "null") && itemGroupId && itemName) {
    return await addItemStockByName(itemGroupId, itemName, quantity, targetWarehouse, itemSku);
  }
  
  // Try to find as standalone item (only if no itemGroupId or group search failed)
  let shoeItem = null;
  if (itemIdValue && itemIdValue !== null && itemIdValue !== "null") {
    console.log(`   🔍 Searching for standalone item with ID: ${itemIdValue}`);
    shoeItem = await ShoeItem.findById(itemIdValue);
  }
  
  if (shoeItem) {
    console.log(`   ✅ Found standalone item: "${shoeItem.itemName}"`);
    
    // Convert to plain object, modify, then update using $set (same fix as PurchaseReceiveController)
    const itemPlain = shoeItem.toObject();
    const oldStock = itemPlain.warehouseStocks?.find(ws => matchesWarehouse(ws.warehouse, targetWarehouse))?.stockOnHand || 0;
    
    if (!itemPlain.warehouseStocks || !Array.isArray(itemPlain.warehouseStocks)) {
      itemPlain.warehouseStocks = [];
    }
    
    // Find or create warehouse stock entry
    let wsEntry = itemPlain.warehouseStocks.find(ws => 
      matchesWarehouse(ws.warehouse, targetWarehouse)
    );
    
    if (!wsEntry) {
      wsEntry = {
        warehouse: targetWarehouse,
        openingStock: 0,
        openingStockValue: 0,
        stockOnHand: 0,
        committedStock: 0,
        availableForSale: 0,
        physicalOpeningStock: 0,
        physicalStockOnHand: 0,
        physicalCommittedStock: 0,
        physicalAvailableForSale: 0,
      };
      itemPlain.warehouseStocks.push(wsEntry);
    }
    
    // Update stock values
    const currentStock = parseFloat(wsEntry.stockOnHand) || 0;
    wsEntry.stockOnHand = currentStock + quantity;
    wsEntry.availableForSale = (parseFloat(wsEntry.availableForSale) || 0) + quantity;
    wsEntry.physicalStockOnHand = (parseFloat(wsEntry.physicalStockOnHand) || 0) + quantity;
    wsEntry.physicalAvailableForSale = (parseFloat(wsEntry.physicalAvailableForSale) || 0) + quantity;
    wsEntry.warehouse = targetWarehouse;
    
    console.log(`   📊 Stock update: ${currentStock} + ${quantity} = ${wsEntry.stockOnHand}`);
    
    // Update using $set to replace entire warehouseStocks array
    const updatedItem = await ShoeItem.findByIdAndUpdate(
      itemIdValue,
      {
        $set: {
          warehouseStocks: itemPlain.warehouseStocks
        }
      },
      { new: true }
    );
    
    if (!updatedItem) {
      console.error(`❌ Failed to update standalone item stock`);
      return { success: false, message: "Failed to update stock" };
    }
    
    console.log(`✅ Added stock for standalone item: ${itemName || itemIdValue}, Quantity: ${quantity}, Warehouse: ${targetWarehouse}`);
    return { success: true, type: 'standalone', warehouse: targetWarehouse };
  } else if (itemIdValue && itemIdValue !== null && itemIdValue !== "null") {
    console.log(`   ❌ Standalone item not found with ID: ${itemIdValue}`);
  }
  
  // Item not found in standalone items, try to find in item groups (fallback if itemGroupId wasn't provided)
  if (itemGroupId && itemName) {
    console.log(`   🔍 Fallback: Trying group item search again...`);
    const nameBasedResult = await addItemStockByName(itemGroupId, itemName, quantity, targetWarehouse, itemSku);
    if (nameBasedResult.success) {
      return nameBasedResult;
    }
  }
  
  let itemGroups = [];
  if (itemGroupId) {
    const specificGroup = await ItemGroup.findById(itemGroupId);
    if (specificGroup && specificGroup.isActive !== false) {
      itemGroups = [specificGroup];
    }
  }
  
  if (itemGroups.length === 0) {
    itemGroups = await ItemGroup.find({ isActive: { $ne: false } });
  }
  
  // Search through groups
  for (const group of itemGroups) {
    if (!group.items || !Array.isArray(group.items)) continue;
    
    for (let i = 0; i < group.items.length; i++) {
      const groupItem = group.items[i];
      const groupItemId = groupItem._id?.toString() || groupItem.id?.toString();
      const compositeId = `${group._id}_${i}`;
      
      const itemIdStr = itemIdValue?.toString() || "";
      const idMatches = itemIdStr && (itemIdStr === groupItemId || itemIdStr === compositeId);
      
      const skuMatches = itemSku && groupItem.sku && 
        groupItem.sku.toLowerCase().trim() === itemSku.toLowerCase().trim();
      
      const nameMatches = itemName && groupItem.name && 
        groupItem.name.toLowerCase().trim() === itemName.toLowerCase().trim();
      
      const isMatch = skuMatches || idMatches || (!itemSku && !groupItem.sku && nameMatches);
      
      if (isMatch) {
        // Use the same fix - convert to plain object, modify, then update using $set
        const groupPlain = group.toObject();
        const itemPlain = groupPlain.items[i];
        
        if (!itemPlain.warehouseStocks) {
          itemPlain.warehouseStocks = [];
        }
        
        let wsEntry = itemPlain.warehouseStocks.find(ws => 
          matchesWarehouse(ws.warehouse, targetWarehouse)
        );
        
        if (!wsEntry) {
          wsEntry = {
            warehouse: targetWarehouse,
            openingStock: 0,
            openingStockValue: 0,
            stockOnHand: 0,
            committedStock: 0,
            availableForSale: 0,
            physicalOpeningStock: 0,
            physicalStockOnHand: 0,
            physicalCommittedStock: 0,
            physicalAvailableForSale: 0,
          };
          itemPlain.warehouseStocks.push(wsEntry);
        }
        
        const currentStock = parseFloat(wsEntry.stockOnHand) || 0;
        wsEntry.stockOnHand = currentStock + quantity;
        wsEntry.availableForSale = (parseFloat(wsEntry.availableForSale) || 0) + quantity;
        wsEntry.physicalStockOnHand = (parseFloat(wsEntry.physicalStockOnHand) || 0) + quantity;
        wsEntry.physicalAvailableForSale = (parseFloat(wsEntry.physicalAvailableForSale) || 0) + quantity;
        wsEntry.warehouse = targetWarehouse;
        
        // Update using $set
        const updateResult = await ItemGroup.findByIdAndUpdate(
          group._id,
          {
            $set: {
              [`items.${i}`]: itemPlain
            }
          },
          { new: true }
        );
        
        if (updateResult) {
          // Update monthly opening stock for purchase
          try {
            const itemId = groupItem._id?.toString() || groupItem.id?.toString();
            if (itemId) {
              await updateMonthlyStockForPurchase(group._id.toString(), itemId, targetWarehouse, quantity, groupItem.name);
            }
          } catch (monthlyError) {
            console.error(`   ⚠️ Error updating monthly stock (non-critical):`, monthlyError);
          }
          
          console.log(`✅ Added stock for item in group: ${groupItem.name} (Group: ${group.name}), Quantity: ${quantity}, Warehouse: ${targetWarehouse}`);
          return { success: true, type: 'group', groupName: group.name, itemName: groupItem.name, warehouse: targetWarehouse };
        }
      }
    }
  }

  // If item is not found in standalone items or groups, auto-create it in ShoeItem with initial stock
  if (itemName && itemName.trim() !== "") {
    try {
      console.log(`📦 Auto-creating standalone item "${itemName}" with stock ${quantity} in warehouse "${targetWarehouse}"`);
      const costPrice = parseFloat(itemMeta?.rate) || parseFloat(itemMeta?.costPrice) || 0;
      const sellingPrice = parseFloat(itemMeta?.sellingPrice) || 0;
      const mrp = parseFloat(itemMeta?.mrp) || sellingPrice || 0;
      const newShoeItem = await ShoeItem.create({
        itemName: itemName.trim(),
        sku: itemSku || itemMeta?.sku || itemMeta?.itemSku || "",
        itemCode: itemMeta?.itemCode || "",
        hsnCode: itemMeta?.hsnCode || "",
        size: itemMeta?.size || "",
        costPrice,
        sellingPrice,
        mrp,
        returnable: Boolean(itemMeta?.returnable),
        taxRateIntra: itemMeta?.tax || itemMeta?.taxCode || "",
        image: itemMeta?.image || "",
        unit: "PCS",
        trackInventory: true,
        sellable: true,
        purchasable: true,
        isActive: true,
        warehouseStocks: [{
          warehouse: targetWarehouse,
          openingStock: quantity,
          openingStockValue: 0,
          stockOnHand: quantity,
          committedStock: 0,
          availableForSale: quantity,
          physicalOpeningStock: quantity,
          physicalStockOnHand: quantity,
          physicalCommittedStock: 0,
          physicalAvailableForSale: quantity,
        }],
      });
      console.log(`✅ Auto-created standalone item "${itemName}" (ID: ${newShoeItem._id}) with ${quantity} stock`);
      return { success: true, type: 'standalone', itemId: newShoeItem._id, warehouse: targetWarehouse };
    } catch (createErr) {
      console.error("Error auto-creating standalone item in addItemStock:", createErr);
    }
  }
  
  console.warn(`⚠️ Item with ID ${itemIdValue || itemName} not found for stock addition`);
  return { success: false, message: `Item with ID ${itemIdValue || itemName} not found` };
};

// Helper function to add stock by name and SKU (when itemId is null)
const addItemStockByName = async (itemGroupId, itemName, quantity, warehouseName, itemSku = null) => {
  console.log(`\n📦 addItemStockByName called:`);
  console.log(`   itemGroupId: ${itemGroupId}`);
  console.log(`   itemName: "${itemName}"`);
  console.log(`   itemSku: "${itemSku || 'none'}"`);
  console.log(`   quantity: ${quantity}`);
  console.log(`   warehouseName: "${warehouseName}"`);
  
  if (!itemGroupId || !itemName) {
    console.log(`   ❌ Missing required fields: itemGroupId=${!!itemGroupId}, itemName=${!!itemName}`);
    return { success: false, message: "itemGroupId and itemName are required when itemId is null" };
  }
  
  const targetWarehouse = warehouseName?.trim() || "Warehouse";
  console.log(`   Target warehouse: "${targetWarehouse}"`);
  
  const group = await ItemGroup.findById(itemGroupId);
  if (!group || group.isActive === false) {
    console.log(`   ❌ Item group ${itemGroupId} not found or inactive`);
    return { success: false, message: `Item group ${itemGroupId} not found or inactive` };
  }
  
  console.log(`   ✅ Found item group: "${group.name}"`);
  
  if (!group.items || !Array.isArray(group.items)) {
    console.log(`   ❌ Item group has no items`);
    return { success: false, message: `Item group ${itemGroupId} has no items` };
  }
  
  console.log(`   Group has ${group.items.length} items`);
  console.log(`   Available items:`, group.items.map((item, idx) => `[${idx}] "${item.name}" (SKU: ${item.sku || 'none'})`).join(', '));
  
  // Find item STRICTLY by SKU first if itemSku is present
  let itemIndex = -1;
  if (itemSku) {
    itemIndex = group.items.findIndex(gi => {
      const skuMatch = gi.sku && gi.sku.trim().toLowerCase() === itemSku.trim().toLowerCase();
      console.log(`   Checking item "${gi.name}" (SKU: ${gi.sku || 'none'}): skuMatch=${skuMatch}`);
      return skuMatch;
    });
  } else {
    itemIndex = group.items.findIndex(gi => {
      const nameMatch = gi.name && gi.name.trim().toLowerCase() === itemName.trim().toLowerCase();
      return nameMatch && !gi.sku;
    });
  }
  
  if (itemIndex === -1) {
    console.log(`   ⚠️ Item with name "${itemName}"${itemSku ? ` and SKU "${itemSku}"` : ''} not found in group "${group.name}". Adding new item to group...`);
    const newItem = {
      name: itemName.trim(),
      sku: itemSku?.trim() || '',
      itemCode: '',
      costPrice: 0,
      sellingPrice: 0,
      stock: quantity,
      warehouseStocks: [{
        warehouse: targetWarehouse,
        openingStock: 0,
        openingStockValue: 0,
        stockOnHand: quantity,
        committedStock: 0,
        availableForSale: quantity,
        physicalOpeningStock: 0,
        physicalStockOnHand: quantity,
        physicalCommittedStock: 0,
        physicalAvailableForSale: quantity,
      }]
    };
    
    const updateResult = await ItemGroup.findByIdAndUpdate(
      itemGroupId,
      { $push: { items: newItem } },
      { new: true }
    );
    
    if (!updateResult) {
      return { success: false, message: "Failed to add item to group" };
    }
    
    return { success: true, type: 'group', groupName: group.name, itemName: itemName, warehouse: targetWarehouse };
  }
  
  console.log(`   ✅ Found item at index ${itemIndex}`);
  const groupItem = group.items[itemIndex];
  console.log(`   Item details: name="${groupItem.name}", SKU="${groupItem.sku || 'none'}"`);
  console.log(`   Current warehouse stocks:`, groupItem.warehouseStocks?.map(ws => `${ws.warehouse} (${ws.stockOnHand})`).join(', ') || 'none');
  
  // Helper function to update warehouse stock
  const updateWarehouseStock = (warehouseStocks, qty, targetWarehouse) => {
    if (!warehouseStocks || warehouseStocks.length === 0) {
      return [{
        warehouse: targetWarehouse,
        openingStock: 0,
        openingStockValue: 0,
        stockOnHand: qty,
        committedStock: 0,
        availableForSale: qty,
        physicalOpeningStock: 0,
        physicalStockOnHand: qty,
        physicalCommittedStock: 0,
        physicalAvailableForSale: qty,
      }];
    }
    
    // Use flexible matching to find warehouse stock
    let warehouseStock = warehouseStocks.find(ws => 
      matchesWarehouse(ws.warehouse, targetWarehouse)
    );
    
    if (!warehouseStock) {
      warehouseStock = {
        warehouse: targetWarehouse,
        openingStock: 0,
        openingStockValue: 0,
        stockOnHand: 0,
        committedStock: 0,
        availableForSale: 0,
        physicalOpeningStock: 0,
        physicalStockOnHand: 0,
        physicalCommittedStock: 0,
        physicalAvailableForSale: 0,
      };
      warehouseStocks.push(warehouseStock);
    }
    
    const currentStockOnHand = parseFloat(warehouseStock.stockOnHand) || 0;
    const currentAvailableForSale = parseFloat(warehouseStock.availableForSale) || 0;
    const currentPhysicalStockOnHand = parseFloat(warehouseStock.physicalStockOnHand) || 0;
    const currentPhysicalAvailableForSale = parseFloat(warehouseStock.physicalAvailableForSale) || 0;
    
    warehouseStock.warehouse = targetWarehouse;
    warehouseStock.stockOnHand = currentStockOnHand + qty;
    warehouseStock.availableForSale = currentAvailableForSale + qty;
    warehouseStock.physicalStockOnHand = currentPhysicalStockOnHand + qty;
    warehouseStock.physicalAvailableForSale = currentPhysicalAvailableForSale + qty;
    
    return warehouseStocks;
  };
  
  // Convert group to plain object, modify, then update using $set (same fix as PurchaseReceiveController)
  const groupPlain = group.toObject();
  const itemPlain = groupPlain.items[itemIndex];
  const oldStock = itemPlain.warehouseStocks?.find(ws => matchesWarehouse(ws.warehouse, targetWarehouse))?.stockOnHand || 0;
  
  // Find or create warehouse stock entry
  if (!itemPlain.warehouseStocks) {
    itemPlain.warehouseStocks = [];
  }
  
  let wsEntry = itemPlain.warehouseStocks.find(ws => 
    matchesWarehouse(ws.warehouse, targetWarehouse)
  );
  
  if (!wsEntry) {
    wsEntry = {
      warehouse: targetWarehouse,
      openingStock: 0,
      openingStockValue: 0,
      stockOnHand: 0,
      committedStock: 0,
      availableForSale: 0,
      physicalOpeningStock: 0,
      physicalStockOnHand: 0,
      physicalCommittedStock: 0,
      physicalAvailableForSale: 0,
    };
    itemPlain.warehouseStocks.push(wsEntry);
  }
  
  // Update stock values
  const currentStock = parseFloat(wsEntry.stockOnHand) || 0;
  wsEntry.stockOnHand = currentStock + quantity;
  wsEntry.availableForSale = (parseFloat(wsEntry.availableForSale) || 0) + quantity;
  wsEntry.physicalStockOnHand = (parseFloat(wsEntry.physicalStockOnHand) || 0) + quantity;
  wsEntry.physicalAvailableForSale = (parseFloat(wsEntry.physicalAvailableForSale) || 0) + quantity;
  wsEntry.warehouse = targetWarehouse;
  
  console.log(`   📊 Stock update: ${currentStock} + ${quantity} = ${wsEntry.stockOnHand}`);
  
  // Update the entire items array using $set
  const updateResult = await ItemGroup.findByIdAndUpdate(
    itemGroupId,
    {
      $set: {
        [`items.${itemIndex}`]: itemPlain
      }
    },
    { new: true }
  );
  
  if (!updateResult) {
    console.error(`❌ Failed to update stock using findByIdAndUpdate`);
    return { success: false, message: "Failed to update stock" };
  }
  
  // Reload to get actual saved values
  const savedGroup = await ItemGroup.findById(itemGroupId);
  const savedItem = savedGroup.items[itemIndex];
  const savedStock = savedItem.warehouseStocks.find(ws => matchesWarehouse(ws.warehouse, targetWarehouse)) || savedItem.warehouseStocks[0];
  
  // Update monthly opening stock for purchase
  try {
    const itemId = savedItem._id?.toString() || savedItem.id?.toString();
    if (itemId) {
      await updateMonthlyStockForPurchase(itemGroupId, itemId, targetWarehouse, quantity, savedItem.name);
    }
  } catch (monthlyError) {
    console.error(`   ⚠️ Error updating monthly stock (non-critical):`, monthlyError);
  }
  
  console.log(`   ✅ Updated warehouse stocks:`, savedItem.warehouseStocks.map(ws => `${ws.warehouse} (${ws.stockOnHand})`).join(', '));
  console.log(`✅ Successfully added stock for item "${groupItem.name}" in group "${group.name}": ${savedStock?.stockOnHand || 0} in "${savedStock?.warehouse || targetWarehouse}"`);
  
  return { success: true, type: 'group', stock: savedStock, groupName: group.name, itemName: groupItem.name, warehouse: targetWarehouse };
};

// Helper function to reduce stock (for reversing bills)
const reduceItemStock = async (itemIdValue, quantity, warehouseName, itemName = null, itemGroupId = null, itemSku = null) => {
  const targetWarehouse = warehouseName?.trim() || "Warehouse";
  console.log(`📦 reduceItemStock: targetWarehouse="${targetWarehouse}", qty=${quantity}, itemName="${itemName}"`);
  
  const updateWarehouseStock = (warehouseStocks, qty, targetWarehouse) => {
    if (!warehouseStocks || warehouseStocks.length === 0) {
      return { success: false, message: `No stock found in warehouse "${targetWarehouse}"` };
    }
    
    // Use flexible matching to find warehouse stock
    let warehouseStock = warehouseStocks.find(ws => 
      matchesWarehouse(ws.warehouse, targetWarehouse)
    );
    
    if (!warehouseStock) {
      console.log(`   ❌ Warehouse "${targetWarehouse}" not found for this item`);
      return { success: false, message: `Warehouse "${targetWarehouse}" not found for this item` };
    }
    
    console.log(`   ✅ Found existing warehouse stock for "${warehouseStock.warehouse}" (matched with "${targetWarehouse}")`);
    
    const currentStockOnHand = parseFloat(warehouseStock.stockOnHand) || 0;
    const currentAvailableForSale = parseFloat(warehouseStock.availableForSale) || 0;
    const currentPhysicalStockOnHand = parseFloat(warehouseStock.physicalStockOnHand) || 0;
    const currentPhysicalAvailableForSale = parseFloat(warehouseStock.physicalAvailableForSale) || 0;
    
    if (currentStockOnHand < qty) {
      console.log(`   ⚠️ Insufficient stock: ${currentStockOnHand} < ${qty}`);
      return { 
        success: false, 
        message: `Insufficient stock in warehouse "${targetWarehouse}". Available: ${currentStockOnHand}, Required: ${qty}` 
      };
    }
    
    warehouseStock.warehouse = targetWarehouse; // Normalize to target warehouse name
    warehouseStock.stockOnHand = Math.max(0, currentStockOnHand - qty);
    warehouseStock.availableForSale = Math.max(0, currentAvailableForSale - qty);
    warehouseStock.physicalStockOnHand = Math.max(0, currentPhysicalStockOnHand - qty);
    warehouseStock.physicalAvailableForSale = Math.max(0, currentPhysicalAvailableForSale - qty);
    
    console.log(`   ✅ Subtracted ${qty} from stock: ${currentStockOnHand} -> ${warehouseStock.stockOnHand}`);
    
    return { success: true, warehouseStocks };
  };
  
  // If itemId is null, use name-based search
  if ((!itemIdValue || itemIdValue === null || itemIdValue === "null") && itemGroupId && itemName) {
    return await reduceItemStockByName(itemGroupId, itemName, quantity, targetWarehouse, itemSku);
  }
  
  let shoeItem = null;
  if (itemIdValue && itemIdValue !== null && itemIdValue !== "null") {
    shoeItem = await ShoeItem.findById(itemIdValue);
  }
  
  if (shoeItem) {
    const result = updateWarehouseStock(shoeItem.warehouseStocks, quantity, targetWarehouse);
    if (!result.success) return result;
    shoeItem.warehouseStocks = result.warehouseStocks;
    await shoeItem.save();
    console.log(`✅ Reduced stock for standalone item: ${itemName || itemIdValue}, Quantity: ${quantity}, Warehouse: ${targetWarehouse}`);
    return { success: true, type: 'standalone', warehouse: targetWarehouse };
  }
  
  if (itemGroupId && itemName) {
    const nameBasedResult = await reduceItemStockByName(itemGroupId, itemName, quantity, targetWarehouse, itemSku);
    if (nameBasedResult.success) return nameBasedResult;
  }
  
  let itemGroups = [];
  if (itemGroupId) {
    const specificGroup = await ItemGroup.findById(itemGroupId);
    if (specificGroup && specificGroup.isActive !== false) {
      itemGroups = [specificGroup];
    }
  }
  
  if (itemGroups.length === 0) {
    itemGroups = await ItemGroup.find({ isActive: { $ne: false } });
  }
  
  for (const group of itemGroups) {
    if (!group.items || !Array.isArray(group.items)) continue;
    
    for (let i = 0; i < group.items.length; i++) {
      const groupItem = group.items[i];
      const groupItemId = groupItem._id?.toString() || groupItem.id?.toString();
      const compositeId = `${group._id}_${i}`;
      
      const itemIdStr = itemIdValue?.toString() || "";
      const idMatches = 
        itemIdStr === groupItemId ||
        itemIdStr === compositeId ||
        itemIdStr.includes(groupItemId) ||
        groupItemId?.includes(itemIdStr);
      
      const nameMatches = itemName && groupItem.name && 
        groupItem.name.toLowerCase().trim() === itemName.toLowerCase().trim();
      
      const skuMatches = itemSku && groupItem.sku && 
        groupItem.sku.toLowerCase().trim() === itemSku.toLowerCase().trim();
      
      const shouldMatch = itemSku ? (skuMatches || idMatches) : (idMatches || nameMatches);
      
      if (shouldMatch) {
        const result = updateWarehouseStock(groupItem.warehouseStocks || [], quantity, targetWarehouse);
        if (!result.success) return result;
        groupItem.warehouseStocks = result.warehouseStocks;
        group.items[i] = groupItem;
        group.markModified('items');
        await group.save();
        
        // Update monthly opening stock for purchase
        try {
          const itemId = groupItem._id?.toString() || groupItem.id?.toString();
          if (itemId) {
            await updateMonthlyStockForPurchase(group._id.toString(), itemId, targetWarehouse, quantity, groupItem.name);
          }
        } catch (monthlyError) {
          console.error(`   ⚠️ Error updating monthly stock (non-critical):`, monthlyError);
        }
        
        return { success: true, type: 'group', groupName: group.name, itemName: groupItem.name, warehouse: targetWarehouse };
      }
    }
  }
  
  return { success: false, message: `Item with ID ${itemIdValue} not found` };
};

// Helper function to reduce stock by name (for reversing)
const reduceItemStockByName = async (itemGroupId, itemName, quantity, warehouseName, itemSku = null) => {
  if (!itemGroupId || !itemName) {
    return { success: false, message: "itemGroupId and itemName are required" };
  }
  
  const targetWarehouse = warehouseName?.trim() || "Warehouse";
  const group = await ItemGroup.findById(itemGroupId);
  if (!group || group.isActive === false) {
    return { success: false, message: `Item group ${itemGroupId} not found or inactive` };
  }
  
  if (!group.items || !Array.isArray(group.items)) {
    return { success: false, message: `Item group ${itemGroupId} has no items` };
  }
  
  let itemIndex = -1;
  if (itemSku) {
    itemIndex = group.items.findIndex(gi => gi.sku && gi.sku.trim().toLowerCase() === itemSku.trim().toLowerCase());
  } else {
    itemIndex = group.items.findIndex(gi => gi.name && gi.name.trim().toLowerCase() === itemName.trim().toLowerCase() && !gi.sku);
    if (itemIndex === -1) {
      itemIndex = group.items.findIndex(gi => gi.name && gi.name.trim().toLowerCase() === itemName.trim().toLowerCase());
    }
  }
  
  if (itemIndex === -1) {
    return { success: false, message: `Item with name "${itemName}"${itemSku ? ` and SKU "${itemSku}"` : ''} not found in group` };
  }
  
  const groupItem = group.items[itemIndex];
  
  const updateWarehouseStock = (warehouseStocks, qty, targetWarehouse) => {
    if (!warehouseStocks || warehouseStocks.length === 0) {
      return { success: false, message: `No stock found in warehouse "${targetWarehouse}"` };
    }
    
    // Use flexible matching to find warehouse stock
    let warehouseStock = warehouseStocks.find(ws => 
      matchesWarehouse(ws.warehouse, targetWarehouse)
    );
    
    if (!warehouseStock) {
      console.log(`   ❌ Warehouse "${targetWarehouse}" not found for this item`);
      return { success: false, message: `Warehouse "${targetWarehouse}" not found for this item` };
    }
    
    console.log(`   ✅ Found existing warehouse stock for "${warehouseStock.warehouse}" (matched with "${targetWarehouse}")`);
    
    const currentStockOnHand = parseFloat(warehouseStock.stockOnHand) || 0;
    const currentAvailableForSale = parseFloat(warehouseStock.availableForSale) || 0;
    const currentPhysicalStockOnHand = parseFloat(warehouseStock.physicalStockOnHand) || 0;
    const currentPhysicalAvailableForSale = parseFloat(warehouseStock.physicalAvailableForSale) || 0;
    
    if (currentStockOnHand < qty) {
      console.log(`   ⚠️ Insufficient stock: ${currentStockOnHand} < ${qty}`);
      return { 
        success: false, 
        message: `Insufficient stock in warehouse "${targetWarehouse}". Available: ${currentStockOnHand}, Required: ${qty}` 
      };
    }
    
    warehouseStock.warehouse = targetWarehouse; // Normalize to target warehouse name
    warehouseStock.stockOnHand = Math.max(0, currentStockOnHand - qty);
    warehouseStock.availableForSale = Math.max(0, currentAvailableForSale - qty);
    warehouseStock.physicalStockOnHand = Math.max(0, currentPhysicalStockOnHand - qty);
    warehouseStock.physicalAvailableForSale = Math.max(0, currentPhysicalAvailableForSale - qty);
    
    console.log(`   ✅ Subtracted ${qty} from stock: ${currentStockOnHand} -> ${warehouseStock.stockOnHand}`);
    
    return { success: true, warehouseStocks };
  };
  
  const result = updateWarehouseStock(groupItem.warehouseStocks || [], quantity, targetWarehouse);
  if (!result.success) return result;
  
  groupItem.warehouseStocks = result.warehouseStocks;
  group.items[itemIndex] = groupItem;
  group.markModified('items');
  await group.save();
  
  // Update monthly opening stock for purchase
  try {
    const itemId = groupItem._id?.toString() || groupItem.id?.toString();
    if (itemId) {
      await updateMonthlyStockForPurchase(group._id.toString(), itemId, targetWarehouse, quantity, groupItem.name);
    }
  } catch (monthlyError) {
    console.error(`   ⚠️ Error updating monthly stock (non-critical):`, monthlyError);
  }
  
  return { success: true, type: 'group', stock: groupItem.warehouseStocks, groupName: group.name, itemName: groupItem.name, warehouse: targetWarehouse };
};

// Helper function to update vendor balance (increase payables)
const updateVendorBalance = async (vendorId, billAmount, operation = 'add') => {
  try {
    if (!vendorId) return { success: false, message: "Vendor ID is required" };
    
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return { success: false, message: "Vendor not found" };
    }
    
    const currentPayables = parseFloat(vendor.payables) || 0;
    
    if (operation === 'add') {
      vendor.payables = currentPayables + billAmount;
    } else if (operation === 'subtract') {
      vendor.payables = Math.max(0, currentPayables - billAmount);
    }
    
    await vendor.save();
    return { success: true, type: 'mongodb' };
  } catch (error) {
    console.error("Error updating vendor balance:", error);
    return { success: false, message: error.message };
  }
};

// Helper to sync pricing (Cost Price, Selling Price, MRP) from bill items back into ItemGroup and ShoeItem
// ─── Posting a bill's effects (stock + vendor payable) exactly once ───────────
// A bill is "posted" in every status except draft/cancelled. Posting adds the stock
// (direct bills only — PO/receive bills get stock at the receive stage) and the vendor
// payable; un-posting reverses both. The bill records whether it is posted
// (`effectsApplied`) so saving a draft and later completing it can't add stock twice.
const isPostedStatus = (status) => {
  const s = (status || "").toString().toLowerCase().trim();
  return Boolean(s) && s !== "draft" && s !== "cancelled";
};

// Bills saved before `effectsApplied` existed were always posted on creation,
// even as drafts (that was the double-stock bug), so treat a missing flag as posted.
const billEffectsApplied = (bill) => bill?.effectsApplied !== false;

// Warehouse that stock goes to: the warehouse chosen on the bill, else the
// user's store from locCode, else the central warehouse.
const resolveBillWarehouse = async (billData = {}, existingBill = null) => {
  const chosen = (billData.warehouse || existingBill?.warehouse || "").toString().trim();
  if (chosen) return chosen;
  const userLocCode = billData.locCode || existingBill?.locCode || "";
  if (userLocCode) {
    const location = getStores().find((st) => String(st.locCode) === String(userLocCode));
    if (location) return mapLocNameToWarehouse(location.name);
  }
  return "Warehouse";
};

// Where an already-posted bill's stock actually is (for reversals). Older bills didn't
// record it; back then admin users' stock always went to "Warehouse".
const postedStockWarehouse = async (bill) => {
  if (bill?.stockWarehouse) return bill.stockWarehouse;
  const userId = bill?.userId || "";
  if (await isAdminUserId(userId)) return "Warehouse";
  return resolveBillWarehouse({}, bill);
};

// direction: "add" posts the bill, "reverse" undoes it
const applyBillEffects = async (bill, { direction, warehouseName, items, finalTotal }) => {
  const sourceType = bill.sourceType || "direct";
  const errors = [];
  if (sourceType === "direct" && Array.isArray(items)) {
    for (const item of items) {
      const qty = parseFloat(item.quantity) || 0;
      if (qty <= 0) continue;
      try {
        const result =
          direction === "add"
            ? await addItemStock(item.itemId, qty, warehouseName, item.itemName, item.itemGroupId, item.itemSku || item.sku, item)
            : await reduceItemStock(item.itemId, qty, warehouseName, item.itemName, item.itemGroupId, item.itemSku || item.sku);
        if (!result?.success) errors.push(`Item ${item.itemName || item.itemId}: ${result?.message || "Unknown error"}`);
      } catch (error) {
        errors.push(`Item ${item.itemName || item.itemId}: ${error.message}`);
      }
    }
  }
  const total = parseFloat(finalTotal) || 0;
  if (bill.vendorId && total > 0) {
    await updateVendorBalance(bill.vendorId, total, direction === "add" ? "add" : "subtract");
  }
  if (errors.length) console.warn(`⚠️ Bill ${bill.billNumber}: some stock updates failed (${direction}):`, errors);
  console.log(`📦 Bill ${bill.billNumber}: ${direction === "add" ? "posted" : "reversed"} (${sourceType}, warehouse "${warehouseName}")`);
};

// Adjust stock for a posted bill whose items changed (posted → posted)
const adjustPostedBillStock = async (oldItems, newItems, warehouseName) => {
  const keyOf = (item) => item.itemId?.toString() || `${item.itemGroupId}_${item.itemName}_${item.itemSku || ""}`;
  const oldMap = new Map();
  (oldItems || []).forEach((item) => oldMap.set(keyOf(item), { qty: (oldMap.get(keyOf(item))?.qty || 0) + (parseFloat(item.quantity) || 0), item }));
  const newMap = new Map();
  (newItems || []).forEach((item) => newMap.set(keyOf(item), { qty: (newMap.get(keyOf(item))?.qty || 0) + (parseFloat(item.quantity) || 0), item }));

  for (const [key, { qty: newQty, item }] of newMap.entries()) {
    const diff = newQty - (oldMap.get(key)?.qty || 0);
    if (diff === 0) continue;
    try {
      const fn = diff > 0 ? addItemStock : reduceItemStock;
      await fn(item.itemId, Math.abs(diff), warehouseName, item.itemName, item.itemGroupId, item.itemSku);
    } catch (error) {
      console.error(`Error adjusting stock for ${item.itemName}:`, error);
    }
  }
  for (const [key, { qty: oldQty, item }] of oldMap.entries()) {
    if (newMap.has(key) || oldQty <= 0) continue;
    try {
      await reduceItemStock(item.itemId, oldQty, warehouseName, item.itemName, item.itemGroupId, item.itemSku);
    } catch (error) {
      console.error(`Error reducing stock for removed item ${item.itemName}:`, error);
    }
  }
};

// ─── Items created by a draft bill stay hidden until the bill is completed ────
const validIds = (ids) => [...new Set((ids || []).map((x) => (x ?? "").toString()).filter((x) => mongoose.Types.ObjectId.isValid(x)))];

// Items (standalone ShoeItem ids or item-group entry ids) that this save of the bill created
const createdItemIdsFrom = (items) =>
  validIds((Array.isArray(items) ? items : []).filter((it) => it && it.createdByBill && it.itemId).map((it) => it.itemId));

// hidden = true hides the items/groups from item lists, false shows them
const setBillItemsHidden = async (itemIds, groupIds, hidden) => {
  const ids = validIds(itemIds);
  const gIds = validIds(groupIds);
  const op = hidden ? "$set" : "$unset";
  const val = hidden ? true : "";
  try {
    if (ids.length) {
      const objIds = ids.map((x) => new mongoose.Types.ObjectId(x));
      await ShoeItem.updateMany({ _id: { $in: objIds } }, { [op]: { awaitingBill: val } });
      await ItemGroup.updateMany(
        { "items._id": { $in: objIds } },
        { [op]: { "items.$[el].awaitingBill": val } },
        { arrayFilters: [{ "el._id": { $in: objIds } }] }
      );
    }
    if (gIds.length) {
      await ItemGroup.updateMany({ _id: { $in: gIds.map((x) => new mongoose.Types.ObjectId(x)) } }, { [op]: { awaitingBill: val } });
    }
  } catch (error) {
    console.error(`Error ${hidden ? "hiding" : "showing"} bill items:`, error);
  }
};

// Remove items/groups a draft bill created that were never received (still hidden)
const deleteUnreceivedBillItems = async (itemIds, groupIds) => {
  const ids = validIds(itemIds).map((x) => new mongoose.Types.ObjectId(x));
  const gIds = validIds(groupIds).map((x) => new mongoose.Types.ObjectId(x));
  try {
    if (ids.length) {
      await ShoeItem.deleteMany({ _id: { $in: ids }, awaitingBill: true });
      await ItemGroup.updateMany(
        { "items._id": { $in: ids } },
        { $pull: { items: { _id: { $in: ids }, awaitingBill: true } } }
      );
    }
    if (gIds.length) {
      // Only groups this bill created that are still hidden and now have no items
      await ItemGroup.deleteMany({ _id: { $in: gIds }, awaitingBill: true, $or: [{ items: { $size: 0 } }, { items: { $exists: false } }] });
    }
  } catch (error) {
    console.error("Error removing unreceived bill items:", error);
  }
};

const syncItemPricesFromBill = async (items) => {
  if (!items || !Array.isArray(items)) return;

  for (const item of items) {
    const cost = parseFloat(item.rate) || parseFloat(item.costPrice) || 0;
    const selling = parseFloat(item.sellingPrice) || 0;
    const mrp = parseFloat(item.mrp) || (selling > 0 ? selling : 0);
    const sku = (item.itemSku || item.sku || "").toString().trim();
    const name = (item.itemName || item.name || "").toString().trim();
    const itemIdStr = (item.itemId || item._id || item.id || "").toString().trim();
    const itemGroupId = (item.itemGroupId || "").toString().trim();

    console.log(`🏷️ syncItemPricesFromBill: item="${name}", SKU="${sku}", cost=${cost}, selling=${selling}, mrp=${mrp}, group="${itemGroupId}"`);

    try {
      let updated = false;

      // 1. Try updating via ItemGroup ID if provided
      if (itemGroupId && mongoose.Types.ObjectId.isValid(itemGroupId)) {
        const group = await ItemGroup.findById(itemGroupId);
        if (group && Array.isArray(group.items)) {
          let itemIndex = group.items.findIndex(gi => {
            const giId = (gi._id?.toString() || gi.id?.toString() || "");
            if (itemIdStr && giId && itemIdStr === giId) return true;
            if (sku && gi.sku && gi.sku.trim().toLowerCase() === sku.toLowerCase()) return true;
            if (!sku && name && gi.name && gi.name.trim().toLowerCase() === name.toLowerCase()) return true;
            return false;
          });

          if (itemIndex !== -1) {
            if (cost > 0) group.items[itemIndex].costPrice = cost;
            if (selling > 0) group.items[itemIndex].sellingPrice = selling;
            if (mrp > 0) group.items[itemIndex].mrp = mrp;
            if (item.returnable !== undefined) group.items[itemIndex].returnable = Boolean(item.returnable);
            group.markModified('items');
            await group.save();
            console.log(`   ✅ Synced prices/returnable in ItemGroup "${group.name}" for item "${group.items[itemIndex].name}"`);
            updated = true;
          }
        }
      }

      // 2. If not updated yet and SKU or name is present, search all groups
      if (!updated && (sku || name)) {
        const queryConditions = [];
        if (sku) queryConditions.push({ "items.sku": { $regex: `^${sku}$`, $options: 'i' } });
        if (name) queryConditions.push({ "items.name": { $regex: `^${name}$`, $options: 'i' } });

        const matchingGroups = await ItemGroup.find({ $or: queryConditions });
        for (const group of matchingGroups) {
          if (!group.items || !Array.isArray(group.items)) continue;
          let itemIndex = group.items.findIndex(gi => {
            if (sku && gi.sku && gi.sku.trim().toLowerCase() === sku.toLowerCase()) return true;
            if (!sku && name && gi.name && gi.name.trim().toLowerCase() === name.toLowerCase()) return true;
            return false;
          });

          if (itemIndex !== -1) {
            if (cost > 0) group.items[itemIndex].costPrice = cost;
            if (selling > 0) group.items[itemIndex].sellingPrice = selling;
            if (mrp > 0) group.items[itemIndex].mrp = mrp;
            if (item.returnable !== undefined) group.items[itemIndex].returnable = Boolean(item.returnable);
            group.markModified('items');
            await group.save();
            console.log(`   ✅ Synced prices/returnable in found ItemGroup "${group.name}" for item "${group.items[itemIndex].name}"`);
            updated = true;
            break;
          }
        }
      }

      // 3. Try updating in standalone ShoeItem
      let shoeItem = null;
      if (itemIdStr && itemIdStr !== "null" && mongoose.Types.ObjectId.isValid(itemIdStr)) {
        shoeItem = await ShoeItem.findById(itemIdStr);
      }
      if (!shoeItem && sku) {
        shoeItem = await ShoeItem.findOne({ sku: { $regex: `^${sku}$`, $options: 'i' } });
      }
      if (!shoeItem && name) {
        shoeItem = await ShoeItem.findOne({ itemName: { $regex: `^${name}$`, $options: 'i' } });
      }

      if (shoeItem) {
        if (cost > 0) shoeItem.costPrice = cost;
        if (selling > 0) shoeItem.sellingPrice = selling;
        if (mrp > 0) shoeItem.mrp = mrp;
        if (item.returnable !== undefined) shoeItem.returnable = Boolean(item.returnable);
        await shoeItem.save();
        console.log(`   ✅ Synced prices/returnable in standalone ShoeItem for "${shoeItem.itemName}"`);
      }
    } catch (err) {
      console.error(`   ❌ Error syncing prices/returnable for "${name || sku}":`, err);
    }
  }
};

// Create a new bill
export const createBill = async (req, res) => {
  try {
    const billData = req.body;
    
    // Validate required fields (drafts can be auto-saved before vendor is picked)
    const isDraftBill = (billData.status || "draft").toString().toLowerCase() === "draft";
    if (!billData.billNumber || !billData.userId || (!isDraftBill && !billData.vendorName)) {
      return res.status(400).json({ message: "Bill number, vendor name, and userId are required" });
    }
    if (!billData.vendorName) {
      billData.vendorName = "";
    }
    if (!billData.billDate) {
      billData.billDate = new Date();
    }
    
    // vendorId is now a UUID string from PostgreSQL Vendor (optional field)
    if (!billData.vendorId) {
      billData.vendorId = null;
    }
    
    // Make billNumber unique per user (email) instead of globally unique
    const existingBill = await Bill.findOne({ 
      billNumber: billData.billNumber,
      userId: billData.userId
    });
    
    if (existingBill) {
      return res.status(409).json({ message: "Bill number already exists for this user" });
    }
    
    // Post the bill (stock + vendor payable) only when it isn't a draft
    const willPost = isPostedStatus(billData.status);
    const stockWarehouse = await resolveBillWarehouse(billData);
    const createdItemIds = createdItemIdsFrom(billData.items);
    const createdGroupIds = validIds(billData.createdGroupIds);
    const bill = await Bill.create({
      ...billData,
      effectsApplied: willPost,
      stockWarehouse: willPost ? stockWarehouse : undefined,
      createdItemIds,
      createdGroupIds,
    });
    // New items appear on the Items page only once the bill is completed
    await setBillItemsHidden(createdItemIds, createdGroupIds, !willPost);

    // Sync item pricing back to ItemGroup and ShoeItem
    if (billData.items && Array.isArray(billData.items)) {
      await syncItemPricesFromBill(billData.items);
    }
    
    // Log vendor activity for bill creation
    if (billData.vendorId) {
      const formatCurrency = (value) => {
        if (!value && value !== 0) return "0.00";
        return new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 2,
        }).format(value).replace("₹", "₹").replace(/\s/g, "");
      };
      
      const originator = getOriginatorName(
        billData.warehouse,
        billData.branch,
        { locName: billData.locCode }
      );
      
      await logVendorActivity({
        vendorId: billData.vendorId,
        eventType: "BILL_ADDED",
        title: "Bill added",
        description: `Bill ${billData.billNumber} of amount ${formatCurrency(billData.finalTotal || 0)} created by ${originator}`,
        originator: originator,
        relatedEntityId: bill._id.toString(),
        relatedEntityType: "bill",
        metadata: {
          billNumber: billData.billNumber,
          amount: billData.finalTotal || 0,
          status: billData.status || "draft",
        },
        changedBy: billData.userId || "",
      });
    }
    
    if (willPost) {
      await applyBillEffects(bill, {
        direction: "add",
        warehouseName: stockWarehouse,
        items: billData.items,
        finalTotal: billData.finalTotal,
      });
    } else {
      console.log(`📋 Bill ${billData.billNumber} saved as draft — stock and payables not posted yet`);
    }
    
    res.status(201).json(bill);
  } catch (error) {
    console.error("Create bill error:", error);
    console.error("Error details:", {
      name: error.name,
      message: error.message,
      code: error.code,
      keyValue: error.keyValue,
      errors: error.errors
    });
    
    if (error.code === 11000) {
      return res.status(409).json({ message: "Bill number already exists" });
    }
    
    // Handle validation errors
    if (error.name === "ValidationError") {
      const errors = Object.values(error.errors).map(e => e.message).join(", ");
      return res.status(400).json({ message: "Validation error", error: errors });
    }
    
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get all bills for a user
export const getBills = async (req, res) => {
  try {
    const { userId, userPower, status, locCode, warehouse } = req.query;
    
    const query = {};
    
    // User is admin if: power === 'admin' OR their locCode is a warehouse-type store OR admin email
    const isAdminEmail = await isAdminUserId(userId); // admin by role, not by email
    const isAdmin = isAdminEmail ||
                    (userPower && (userPower.toLowerCase() === 'admin' || userPower.toLowerCase() === 'super_admin')) ||
                    (locCode && isWarehouseStore(locCode)); // 858 = Warehouse, 103 = WAREHOUSE
    
    // If admin has switched to a specific store (not Warehouse), filter by that store
    const isAdminViewingSpecificStore = isAdmin && warehouse && warehouse !== "All Stores";
    const effectiveStoreName = warehouse || (locCode ? resolveStoreName(locCode) : "");

    if (!isAdmin || isAdminViewingSpecificStore) {
      const storeOr = [];
      if (effectiveStoreName && effectiveStoreName !== "All Stores") {
        storeOr.push(
          { warehouse: effectiveStoreName },
          { branch: effectiveStoreName },
          { locCode: effectiveStoreName }
        );
      }
      if (!isAdmin && locCode) {
        storeOr.push({ locCode: String(locCode) });
      }
      if (storeOr.length > 0) {
        query.$or = storeOr;
        console.log(`💰 Filtering bills for store:`, storeOr);
      } else if (!isAdmin && userId) {
        const userIdStr = userId.toString();
        if (userIdStr.includes('@')) {
          query.userId = { $regex: `^${userIdStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
        } else {
          query.userId = userIdStr;
        }
      }
    }
    // If admin, no userId filter - show all bills
    
    if (status) query.status = status;
    
    const bills = await Bill.find(query)
      .sort({ createdAt: -1 });
    res.status(200).json(bills);
  } catch (error) {
    console.error("Get bills error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get a single bill by ID
export const getBillById = async (req, res) => {
  try {
    const { id } = req.params;
    const bill = await Bill.findById(id);
    
    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }

    const billObj = bill.toObject();
    let hasUpdates = false;

    if (billObj.items && Array.isArray(billObj.items)) {
      for (let i = 0; i < billObj.items.length; i++) {
        const item = billObj.items[i];
        const itemId = item.itemId?.toString();
        const itemGroupId = item.itemGroupId?.toString();
        let targetSku = item.sku || item.itemSku || "";

        let resolved = false;

        // 1. Check group items first if itemGroupId is set
        if (itemGroupId) {
          const group = await ItemGroup.findById(itemGroupId);
          if (group && Array.isArray(group.items)) {
            const found = group.items.find(gi => 
              (itemId && (gi._id?.toString() === itemId || gi.id?.toString() === itemId)) ||
              (targetSku && gi.sku && gi.sku.trim().toLowerCase() === targetSku.trim().toLowerCase())
            );
            if (found) {
              if (found.sku) targetSku = found.sku;
              if (found.name && !billObj.items[i].itemName) billObj.items[i].itemName = found.name;
              if (found.hsnCode && !billObj.items[i].hsnCode) billObj.items[i].hsnCode = found.hsnCode;
              if (found.itemCode && !billObj.items[i].itemCode) billObj.items[i].itemCode = found.itemCode;
              if (found.returnable !== undefined && found.returnable !== null && billObj.items[i].returnable === undefined) {
                billObj.items[i].returnable = found.returnable;
              }
              resolved = true;
            }
          }
        }

        // 2. Check standalone ShoeItem
        if (!resolved && itemId && itemId !== "null" && mongoose.Types.ObjectId.isValid(itemId)) {
          const shoeItem = await ShoeItem.findById(itemId);
          if (shoeItem) {
            if (shoeItem.sku) targetSku = shoeItem.sku;
            if (shoeItem.itemName && !billObj.items[i].itemName) billObj.items[i].itemName = shoeItem.itemName;
            if (shoeItem.hsnCode && !billObj.items[i].hsnCode) billObj.items[i].hsnCode = shoeItem.hsnCode;
            if (shoeItem.itemCode && !billObj.items[i].itemCode) billObj.items[i].itemCode = shoeItem.itemCode;
            if (shoeItem.returnable !== undefined && billObj.items[i].returnable === undefined) {
              billObj.items[i].returnable = shoeItem.returnable;
            }
          }
        }

        if (targetSku) {
          if (billObj.items[i].sku !== targetSku || billObj.items[i].itemSku !== targetSku) {
            billObj.items[i].sku = targetSku;
            billObj.items[i].itemSku = targetSku;
            if (bill.items && bill.items[i]) {
              bill.items[i].sku = targetSku;
              bill.items[i].itemSku = targetSku;
              hasUpdates = true;
            }
          }
        }
      }
    }

    if (hasUpdates) {
      await bill.save().catch(err => console.warn("Could not sync bill SKUs in getBillById:", err));
    }
    
    res.status(200).json(billObj);
  } catch (error) {
    console.error("Get bill error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Update a bill
export const updateBill = async (req, res) => {
  try {
    const { id } = req.params;
    const billData = req.body;
    
    // Get existing bill to check status changes
    const existingBill = await Bill.findById(id);
    if (!existingBill) {
      return res.status(404).json({ message: "Bill not found" });
    }
    
    const oldStatus = existingBill.status;
    const newStatus = billData.status || oldStatus;
    const oldFinalTotal = parseFloat(existingBill.finalTotal) || 0;
    const newFinalTotal = parseFloat(billData.finalTotal) || oldFinalTotal;
    const wasPosted = billEffectsApplied(existingBill);
    const willPost = isPostedStatus(newStatus);
    // Never let the client overwrite the posting bookkeeping
    delete billData.effectsApplied;
    delete billData.stockWarehouse;

    // Items this bill created (earlier saves + this one). Ones dropped from a draft
    // bill were never received, so they are removed.
    const lineItemIds = Array.isArray(billData.items) ? validIds(billData.items.map((it) => it?.itemId)) : null;
    const allCreatedIds = validIds([...(existingBill.createdItemIds || []), ...createdItemIdsFrom(billData.items)]);
    const createdItemIds = lineItemIds ? allCreatedIds.filter((x) => lineItemIds.includes(x)) : allCreatedIds;
    const droppedItemIds = allCreatedIds.filter((x) => !createdItemIds.includes(x));
    const createdGroupIds = validIds([...(existingBill.createdGroupIds || []), ...(billData.createdGroupIds || [])]);
    delete billData.createdGroupIds;
    billData.createdItemIds = createdItemIds;
    billData.createdGroupIds = createdGroupIds;

    console.log(`\n🔄 BILL UPDATE ${existingBill.billNumber}: "${oldStatus}" -> "${newStatus}" (posted: ${wasPosted} -> ${willPost})`);

    if (wasPosted && !willPost) {
      // e.g. completed -> draft: take the stock and payable back out
      await applyBillEffects(existingBill, {
        direction: "reverse",
        warehouseName: await postedStockWarehouse(existingBill),
        items: existingBill.items,
        finalTotal: oldFinalTotal,
      });
      billData.effectsApplied = false;
      billData.stockWarehouse = null;
    } else if (!wasPosted && willPost) {
      // e.g. draft -> completed: post it now (first and only time)
      const warehouseName = await resolveBillWarehouse(billData, existingBill);
      await applyBillEffects({ ...existingBill.toObject(), ...billData }, {
        direction: "add",
        warehouseName,
        items: billData.items || existingBill.items,
        finalTotal: newFinalTotal,
      });
      billData.effectsApplied = true;
      billData.stockWarehouse = warehouseName;
    } else if (wasPosted && willPost) {
      // Still posted: apply only what changed
      const vendorId = billData.vendorId || existingBill.vendorId;
      if (vendorId && oldFinalTotal !== newFinalTotal) {
        const difference = newFinalTotal - oldFinalTotal;
        await updateVendorBalance(vendorId, Math.abs(difference), difference > 0 ? "add" : "subtract");
      }
      const sourceType = billData.sourceType || existingBill.sourceType || "direct";
      const stockWarehouse = await postedStockWarehouse(existingBill);
      if (sourceType === "direct" && Array.isArray(billData.items)) {
        await adjustPostedBillStock(existingBill.items, billData.items, stockWarehouse);
      }
      billData.effectsApplied = true;
      billData.stockWarehouse = stockWarehouse;
    }
    
    const bill = await Bill.findByIdAndUpdate(
      id,
      billData,
      { new: true, runValidators: true }
    );
    
    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }

    // Show the bill's new items once it's completed; hide them again while it's a draft
    await setBillItemsHidden(createdItemIds, createdGroupIds, !willPost);
    if (!willPost && droppedItemIds.length) {
      await deleteUnreceivedBillItems(droppedItemIds, []);
    }

    // Sync item pricing back to ItemGroup and ShoeItem
    if (billData.items && Array.isArray(billData.items)) {
      await syncItemPricesFromBill(billData.items);
    }
    
    // Log vendor activity for bill updates
    const vendorId = billData.vendorId || existingBill.vendorId;
    if (vendorId) {
      const formatCurrency = (value) => {
        if (!value && value !== 0) return "0.00";
        return new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 2,
        }).format(value).replace("₹", "₹").replace(/\s/g, "");
      };
      
      // Log status changes
      if (oldStatus !== newStatus) {
        const originator = getOriginatorName(
          billData.warehouse || existingBill.warehouse,
          billData.branch || existingBill.branch,
          { locName: billData.locCode || existingBill.locCode }
        );
        
        let description = "";
        if (newStatus === "open") {
          description = `Bill ${bill.billNumber} marked as open by ${originator}`;
        } else if (newStatus === "draft") {
          description = `Bill ${bill.billNumber} marked as draft by ${originator}`;
        } else if (newStatus === "paid") {
          description = `Bill ${bill.billNumber} marked as paid by ${originator}`;
        }
        
        if (description) {
          await logVendorActivity({
            vendorId: vendorId,
            eventType: "BILL_UPDATED",
            title: "Bill updated",
            description: description,
            originator: originator,
            relatedEntityId: bill._id.toString(),
            relatedEntityType: "bill",
            metadata: {
              billNumber: bill.billNumber,
              oldStatus,
              newStatus,
            },
            changedBy: billData.userId || existingBill.userId || "",
          });
        }
      }
    }
    
    res.status(200).json(bill);
  } catch (error) {
    console.error("Update bill error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Delete a bill
export const deleteBill = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get the bill before deleting to reverse operations
    const bill = await Bill.findById(id);
    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }
    
    // A draft's new items were never received — remove them with the bill
    if (!billEffectsApplied(bill)) {
      await deleteUnreceivedBillItems(bill.createdItemIds, bill.createdGroupIds);
    }

    // Reverse the stock and payable only if this bill had posted them
    if (billEffectsApplied(bill)) {
      await applyBillEffects(bill, {
        direction: "reverse",
        warehouseName: await postedStockWarehouse(bill),
        items: bill.items,
        finalTotal: bill.finalTotal,
      });
    }
    
    const deletedBill = await Bill.findByIdAndDelete(id);
    
    if (!deletedBill) {
      return res.status(404).json({ message: "Bill not found" });
    }
    
    res.status(200).json({ message: "Bill deleted successfully" });
  } catch (error) {
    console.error("Delete bill error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Convert Purchase Order to Bill
export const convertPurchaseOrderToBill = async (req, res) => {
  try {
    const { purchaseOrderId } = req.params;
    const { billNumber, billDate, dueDate, warehouse, branch } = req.body;
    
    // Import PurchaseOrder model
    const PurchaseOrder = (await import("../model/PurchaseOrder.js")).default;
    
    // Get the purchase order
    const purchaseOrder = await PurchaseOrder.findById(purchaseOrderId);
    if (!purchaseOrder) {
      return res.status(404).json({ message: "Purchase order not found" });
    }
    
    // Check if bill already exists for this PO
    const existingBill = await Bill.findOne({ purchaseOrderId: purchaseOrderId });
    if (existingBill) {
      return res.status(409).json({ 
        message: "Bill already exists for this purchase order",
        billId: existingBill._id 
      });
    }
    
    // First, convert items and calculate amounts
    const convertedItems = purchaseOrder.items.map(item => {
        // Ensure we have proper numeric values - parse all amounts
        const quantity = parseFloat(item.quantity) || 0;
        const rate = parseFloat(item.rate) || 0;
        
        // ALWAYS calculate baseAmount from quantity and rate (don't trust stored value if it's 0)
        // This ensures amounts are correct even if PO wasn't saved properly
        const baseAmount = quantity * rate;
        
        // Get tax percentages
        const cgstPercent = parseFloat(item.cgstPercent) || 0;
        const sgstPercent = parseFloat(item.sgstPercent) || 0;
        const igstPercent = parseFloat(item.igstPercent) || 0;
        const isInterState = item.isInterState || false;
        
        // ALWAYS recalculate tax amounts from baseAmount and percentages
        // This ensures taxes are correct
        let cgstAmount = 0;
        let sgstAmount = 0;
        let igstAmount = 0;
        
        if (isInterState && igstPercent > 0) {
          igstAmount = (baseAmount * igstPercent) / 100;
        } else {
          if (cgstPercent > 0) {
            cgstAmount = (baseAmount * cgstPercent) / 100;
          }
          if (sgstPercent > 0) {
            sgstAmount = (baseAmount * sgstPercent) / 100;
          }
        }
        
        // Round tax amounts to 2 decimal places
        cgstAmount = Math.round(cgstAmount * 100) / 100;
        sgstAmount = Math.round(sgstAmount * 100) / 100;
        igstAmount = Math.round(igstAmount * 100) / 100;
        
        // Calculate line tax total
        const lineTaxTotal = cgstAmount + sgstAmount + igstAmount;
        
        // Get discounted amount (if any discount was applied at item level)
        const discountedAmount = parseFloat(item.discountedAmount) || 0;
        
        // Calculate line total (baseAmount + taxes, or discountedAmount + taxes if discount applied)
        const amountForTotal = discountedAmount > 0 ? discountedAmount : baseAmount;
        const lineTotal = amountForTotal + lineTaxTotal;
        
        // Amount field should show baseAmount (quantity * rate)
        const amount = baseAmount;
        
        console.log(`📊 Converting PO item to Bill: ${item.itemName || 'Unknown'}`);
        console.log(`   Quantity: ${quantity}, Rate: ${rate}, BaseAmount: ${baseAmount}`);
        console.log(`   CGST: ${cgstAmount}, SGST: ${sgstAmount}, IGST: ${igstAmount}`);
        console.log(`   LineTaxTotal: ${lineTaxTotal}, LineTotal: ${lineTotal}`);
        
        return {
          itemId: item.itemId,
          itemName: item.itemName,
          itemDescription: item.itemDescription || "",
          account: item.account || "",
          size: item.size || "",
          quantity: quantity,
          rate: rate,
          tax: item.tax || "",
          amount: amount,
          baseAmount: baseAmount,
          discountedAmount: discountedAmount,
          cgstAmount: cgstAmount,
          sgstAmount: sgstAmount,
          igstAmount: igstAmount,
          lineTaxTotal: lineTaxTotal,
          lineTotal: lineTotal,
          taxCode: item.taxCode || "",
          taxPercent: parseFloat(item.taxPercent) || 0,
          cgstPercent: cgstPercent,
          sgstPercent: sgstPercent,
          igstPercent: igstPercent,
          isInterState: isInterState,
          itemGroupId: item.itemGroupId || null,
          itemSku: item.itemSku || "",
        };
      });
    
    // Calculate totals from converted items
    const subTotal = convertedItems.reduce((sum, item) => sum + (item.baseAmount || 0), 0);
    const totalTax = convertedItems.reduce((sum, item) => sum + (item.lineTaxTotal || 0), 0);
    const totalTaxAmount = convertedItems.reduce((sum, item) => {
      return sum + (item.cgstAmount || 0) + (item.sgstAmount || 0) + (item.igstAmount || 0);
    }, 0);
    const discountAmount = parseFloat(purchaseOrder.discountAmount) || 0;
    const tdsTcsAmount = parseFloat(purchaseOrder.tdsTcsAmount) || 0;
    const adjustment = parseFloat(purchaseOrder.adjustment) || 0;
    const finalTotal = subTotal + totalTax - discountAmount - tdsTcsAmount + adjustment;
    
    console.log(`📊 PO to Bill Conversion Totals:`);
    console.log(`   SubTotal: ${subTotal}, TotalTax: ${totalTax}, FinalTotal: ${finalTotal}`);
    
    // Prepare bill data from purchase order
    const billData = {
      vendorId: purchaseOrder.vendorId,
      vendorName: purchaseOrder.vendorName,
      branch: branch || purchaseOrder.branch || "",
      billNumber: billNumber || `BILL-${purchaseOrder.orderNumber}`,
      orderNumber: purchaseOrder.orderNumber,
      billDate: billDate ? new Date(billDate) : new Date(),
      dueDate: dueDate ? new Date(dueDate) : null,
      paymentTerms: purchaseOrder.paymentTerms || "Net 60",
      subject: `Bill for Purchase Order ${purchaseOrder.orderNumber}`,
      reverseCharge: false,
      taxExclusive: true,
      atTransactionLevel: true,
      sourceOfSupply: "",
      destinationOfSupply: "",
      warehouse: warehouse || "Warehouse",
      items: convertedItems,
      discount: purchaseOrder.discount || { value: "0", type: "%" },
      applyDiscountAfterTax: purchaseOrder.applyDiscountAfterTax || false,
      totalTaxAmount: totalTaxAmount,
      tdsTcsType: purchaseOrder.tdsTcsType || "TDS",
      tdsTcsTax: purchaseOrder.tdsTcsTax || "",
      tdsTcsAmount: tdsTcsAmount,
      adjustment: adjustment,
      subTotal: subTotal,
      discountAmount: discountAmount,
      totalTax: totalTax,
      finalTotal: finalTotal,
      notes: `Converted from Purchase Order ${purchaseOrder.orderNumber}`,
      userId: purchaseOrder.userId,
      locCode: purchaseOrder.locCode || "",
      status: "open", // Default to "open" when converting from PO
      purchaseOrderId: purchaseOrderId,
      sourceType: "from_po",
    };
    
    // Create the bill
    const bill = await Bill.create(billData);
    
    // Process the bill (update vendor balance only, NO stock addition)
    // IMPORTANT: Stock should only be added when Purchase Receive is created
    // PO → Bill conversion does NOT add stock (stock will be added later when Receive is created)
    if (billData.finalTotal > 0) {
      console.log(`📦 Converting PO to Bill - updating vendor balance only (stock will be added when Receive is created)`);
      
      // Update vendor balance only (do NOT add stock)
      if (billData.vendorId) {
        await updateVendorBalance(billData.vendorId, billData.finalTotal, 'add');
        console.log(`✅ Updated vendor balance - increased payables by ${billData.finalTotal}`);
      }
    }
    
    res.status(201).json(bill);
  } catch (error) {
    console.error("Convert purchase order to bill error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Convert Purchase Receive to Bill
export const convertPurchaseReceiveToBill = async (req, res) => {
  try {
    const { purchaseReceiveId } = req.params;
    const { billNumber, billDate, dueDate, branch } = req.body;
    
    // Import PurchaseReceive model
    const PurchaseReceive = (await import("../model/PurchaseReceive.js")).default;
    
    // Get the purchase receive
    const purchaseReceive = await PurchaseReceive.findById(purchaseReceiveId);
    if (!purchaseReceive) {
      return res.status(404).json({ message: "Purchase receive not found" });
    }
    
    // Check if bill already exists for this Receive
    const existingBill = await Bill.findOne({ purchaseReceiveId: purchaseReceiveId });
    if (existingBill) {
      return res.status(409).json({ 
        message: "Bill already exists for this purchase receive",
        billId: existingBill._id 
      });
    }
    
    // Get the purchase order to get item details (rates, taxes, etc.)
    const PurchaseOrder = (await import("../model/PurchaseOrder.js")).default;
    const purchaseOrder = await PurchaseOrder.findById(purchaseReceive.purchaseOrderId);
    
    if (!purchaseOrder) {
      console.error(`❌ Purchase Order not found: ${purchaseReceive.purchaseOrderId}`);
      return res.status(404).json({ message: "Purchase order not found for this receive" });
    }
    
    console.log(`✅ Found Purchase Order: ${purchaseOrder.orderNumber} with ${purchaseOrder.items?.length || 0} items`);
    
    // Create a map of items from PO for rates/taxes
    // Use multiple keys for better matching (itemId, itemName, SKU, itemGroupId)
    const poItemMap = new Map();
    if (purchaseOrder && purchaseOrder.items) {
      purchaseOrder.items.forEach(item => {
        // Add multiple keys for flexible matching
        const itemIdKey = item.itemId?.toString();
        const itemNameKey = item.itemName?.toLowerCase().trim();
        const skuKey = item.itemSku?.toLowerCase().trim();
        const itemGroupIdKey = item.itemGroupId?.toString();
        
        if (itemIdKey) poItemMap.set(itemIdKey, item);
        if (itemNameKey) poItemMap.set(`name:${itemNameKey}`, item);
        if (skuKey) poItemMap.set(`sku:${skuKey}`, item);
        if (itemGroupIdKey && itemNameKey) poItemMap.set(`group:${itemGroupIdKey}:${itemNameKey}`, item);
        
        console.log(`   PO Item: ${item.itemName}, Rate: ${item.rate || 0}, Quantity: ${item.quantity || 0}, ItemId: ${itemIdKey || 'null'}, SKU: ${skuKey || 'none'}`);
      });
    } else {
      console.warn(`⚠️ Purchase Order has no items!`);
    }
    
    // Prepare bill items from purchase receive (use received quantities)
    const billItems = purchaseReceive.items.map(receiveItem => {
      // Try multiple matching strategies
      let poItem = null;
      
      // Strategy 1: Match by itemId
      if (receiveItem.itemId) {
        poItem = poItemMap.get(receiveItem.itemId.toString());
      }
      
      // Strategy 2: Match by itemName (case-insensitive)
      if (!poItem && receiveItem.itemName) {
        poItem = poItemMap.get(`name:${receiveItem.itemName.toLowerCase().trim()}`);
      }
      
      // Strategy 3: Match by SKU
      if (!poItem && receiveItem.itemSku) {
        poItem = poItemMap.get(`sku:${receiveItem.itemSku.toLowerCase().trim()}`);
      }
      
      // Strategy 4: Match by itemGroupId + itemName (for grouped items)
      if (!poItem && receiveItem.itemGroupId && receiveItem.itemName) {
        poItem = poItemMap.get(`group:${receiveItem.itemGroupId.toString()}:${receiveItem.itemName.toLowerCase().trim()}`);
      }
      
      if (!poItem || Object.keys(poItem).length === 0) {
        console.warn(`⚠️ PO item not found for receive item: ${receiveItem.itemName}`);
        console.warn(`   Receive item - ItemId: ${receiveItem.itemId}, ItemName: ${receiveItem.itemName}, SKU: ${receiveItem.itemSku}, GroupId: ${receiveItem.itemGroupId}`);
      }
      
      const receivedQty = parseFloat(receiveItem.received) || 0;
      const rate = parseFloat(poItem?.rate) || 0;
      
      if (rate === 0) {
        console.warn(`⚠️ Rate is 0 for item: ${receiveItem.itemName}`);
        console.warn(`   PO item rate: ${poItem?.rate}, PO item: ${JSON.stringify(poItem ? { name: poItem.itemName, rate: poItem.rate, quantity: poItem.quantity } : 'not found')}`);
      }
      
      // ALWAYS calculate baseAmount from received quantity and rate
      const baseAmount = receivedQty * rate;
      
      // Get tax percentages from PO item (use safe access)
      const cgstPercent = parseFloat(poItem?.cgstPercent) || 0;
      const sgstPercent = parseFloat(poItem?.sgstPercent) || 0;
      const igstPercent = parseFloat(poItem?.igstPercent) || 0;
      const isInterState = poItem?.isInterState || false;
      
      // ALWAYS recalculate tax amounts based on received quantity and baseAmount
      // Don't use PO tax amounts directly as they're based on PO quantity, not received quantity
      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;
      
      if (isInterState && igstPercent > 0) {
        igstAmount = (baseAmount * igstPercent) / 100;
      } else {
        if (cgstPercent > 0) {
          cgstAmount = (baseAmount * cgstPercent) / 100;
        }
        if (sgstPercent > 0) {
          sgstAmount = (baseAmount * sgstPercent) / 100;
        }
      }
      
      // Round tax amounts to 2 decimal places
      cgstAmount = Math.round(cgstAmount * 100) / 100;
      sgstAmount = Math.round(sgstAmount * 100) / 100;
      igstAmount = Math.round(igstAmount * 100) / 100;
      
      // Calculate line tax total
      const lineTaxTotal = cgstAmount + sgstAmount + igstAmount;
      
      // Get discounted amount (if any discount was applied at item level in PO)
      const discountedAmount = parseFloat(poItem?.discountedAmount) || 0;
      
      // Calculate line total
      const amountForTotal = discountedAmount > 0 ? discountedAmount : baseAmount;
      const lineTotal = amountForTotal + lineTaxTotal;
      
      console.log(`📊 Converting Receive item to Bill: ${receiveItem.itemName || 'Unknown'}`);
      console.log(`   ReceivedQty: ${receivedQty}, Rate: ${rate}, BaseAmount: ${baseAmount}`);
      console.log(`   CGST: ${cgstAmount}, SGST: ${sgstAmount}, IGST: ${igstAmount}`);
      console.log(`   LineTaxTotal: ${lineTaxTotal}, LineTotal: ${lineTotal}`);
      
      return {
        itemId: receiveItem.itemId,
        itemName: receiveItem.itemName,
        itemDescription: receiveItem.itemDescription || "",
        account: poItem?.account || "",
        size: poItem?.size || "",
        quantity: receivedQty,
        rate: rate,
        tax: poItem?.tax || "",
        amount: baseAmount,
        baseAmount: baseAmount,
        discountedAmount: discountedAmount,
        cgstAmount: cgstAmount,
        sgstAmount: sgstAmount,
        igstAmount: igstAmount,
        lineTaxTotal: lineTaxTotal,
        lineTotal: lineTotal,
        taxCode: poItem?.taxCode || "",
        taxPercent: parseFloat(poItem?.taxPercent) || 0,
        cgstPercent: cgstPercent,
        sgstPercent: sgstPercent,
        igstPercent: igstPercent,
        isInterState: isInterState,
        itemGroupId: receiveItem.itemGroupId || poItem?.itemGroupId || null,
        itemSku: receiveItem.sku || receiveItem.itemSku || poItem?.sku || poItem?.itemSku || "",
        sku: receiveItem.sku || receiveItem.itemSku || poItem?.sku || poItem?.itemSku || "",
        itemCode: receiveItem.itemCode || poItem?.itemCode || "",
      };
    });
    
    // Calculate totals from converted items
    const subTotal = billItems.reduce((sum, item) => sum + (item.baseAmount || 0), 0);
    const totalTax = billItems.reduce((sum, item) => sum + (item.lineTaxTotal || 0), 0);
    const totalTaxAmount = billItems.reduce((sum, item) => {
      return sum + (item.cgstAmount || 0) + (item.sgstAmount || 0) + (item.igstAmount || 0);
    }, 0);
    const discountAmount = parseFloat(purchaseOrder?.discountAmount) || 0;
    const tdsTcsAmount = parseFloat(purchaseOrder?.tdsTcsAmount) || 0;
    const adjustment = parseFloat(purchaseOrder?.adjustment) || 0;
    const finalTotal = subTotal + totalTax - discountAmount - tdsTcsAmount + adjustment;
    
    console.log(`📊 Receive to Bill Conversion Totals:`);
    console.log(`   SubTotal: ${subTotal}, TotalTax: ${totalTax}, FinalTotal: ${finalTotal}`);
    
    // Prepare bill data
    const billData = {
      vendorId: purchaseReceive.vendorId,
      vendorName: purchaseReceive.vendorName,
      branch: branch || "",
      billNumber: billNumber || `BILL-${purchaseReceive.receiveNumber}`,
      orderNumber: purchaseReceive.purchaseOrderNumber,
      billDate: billDate ? new Date(billDate) : new Date(),
      dueDate: dueDate ? new Date(dueDate) : null,
      paymentTerms: "Net 60",
      subject: `Bill for Purchase Receive ${purchaseReceive.receiveNumber}`,
      reverseCharge: false,
      taxExclusive: true,
      atTransactionLevel: true,
      sourceOfSupply: "",
      destinationOfSupply: "",
      warehouse: "Warehouse", // Use default since stock was already added at Receive
      items: billItems,
      discount: purchaseOrder?.discount || { value: "0", type: "%" },
      applyDiscountAfterTax: purchaseOrder?.applyDiscountAfterTax || false,
      totalTaxAmount: totalTaxAmount,
      tdsTcsType: purchaseOrder?.tdsTcsType || "TDS",
      tdsTcsTax: purchaseOrder?.tdsTcsTax || "",
      tdsTcsAmount: tdsTcsAmount,
      adjustment: adjustment,
      subTotal: subTotal,
      discountAmount: discountAmount,
      totalTax: totalTax,
      finalTotal: finalTotal,
      notes: `Converted from Purchase Receive ${purchaseReceive.receiveNumber}`,
      userId: purchaseReceive.userId,
      locCode: purchaseReceive.locCode || "",
      status: "open", // Default to "open"
      purchaseOrderId: purchaseReceive.purchaseOrderId,
      purchaseReceiveId: purchaseReceiveId,
      sourceType: "from_receive",
    };
    
    // Create the bill
    const bill = await Bill.create(billData);
    
    // IMPORTANT: For PO → Receive → Bill workflow:
    // Stock was already added when Purchase Receive was created
    // So we should NOT add stock again here
    // Only update vendor balance
    
    if (billData.finalTotal > 0) {
      // Update vendor balance only (stock already handled at Receive stage)
      if (billData.vendorId) {
        await updateVendorBalance(billData.vendorId, billData.finalTotal, 'add');
        console.log(`✅ Converted Receive to Bill - updated vendor balance only (stock already added at Receive)`);
      }
    }
    
    res.status(201).json(bill);
  } catch (error) {
    console.error("Convert purchase receive to bill error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};



// Email selected bills: POST /purchase/bills/email { billIds: [], to: "a@x.com, b@y.com", subject?, message? }
export const emailBills = async (req, res) => {
  try {
    const { billIds, to, subject, message } = req.body || {};
    if (!isEmailConfigured()) {
      return res.status(503).json({
        message: "Email is not set up on the server. Add EMAIL_USER and EMAIL_PASSWORD (and optionally EMAIL_SERVICE) to the backend .env and restart it.",
        code: "EMAIL_NOT_CONFIGURED",
      });
    }
    const ids = (Array.isArray(billIds) ? billIds : []).filter((x) => mongoose.Types.ObjectId.isValid(x));
    if (ids.length === 0) return res.status(400).json({ message: "Select at least one bill." });
    if (ids.length > 50) return res.status(400).json({ message: "You can email up to 50 bills at a time." });

    const recipients = String(to || "")
      .split(/[,;\s]+/)
      .map((e) => e.trim())
      .filter(Boolean);
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (recipients.length === 0 || recipients.some((e) => !emailRe.test(e))) {
      return res.status(400).json({ message: "Enter valid recipient email address(es), separated by commas." });
    }
    if (recipients.length > 10) return res.status(400).json({ message: "You can send to up to 10 recipients at a time." });

    const bills = await Bill.find({ _id: { $in: ids } }).lean();
    if (bills.length === 0) return res.status(404).json({ message: "Bills not found." });

    const finalSubject =
      (subject && String(subject).trim().slice(0, 200)) ||
      (bills.length === 1 ? `Bill ${bills[0].billNumber}` : `${bills.length} Bills`);
    await sendBillsEmail({ to: recipients, subject: finalSubject, message: String(message || "").slice(0, 5000), bills });
    return res.status(200).json({ message: `Emailed ${bills.length} bill(s) to ${recipients.join(", ")}.` });
  } catch (error) {
    console.error("Email bills error:", error);
    return res.status(500).json({ message: `Could not send the email: ${error.message}` });
  }
};
