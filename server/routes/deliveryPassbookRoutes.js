const express = require("express");

const router = express.Router();

const {
  getDeliveryCashAccounts,
  getDeliveryBoyPassbook,
  getDeliveryDailyCashReport
  
} = require("../controller/deliveryPassbookController");

// All delivery boys + their current cash balance
router.get("/", getDeliveryCashAccounts);

// Particular delivery boy passbook


router.get("/daily-report", getDeliveryDailyCashReport);

router.get("/:deliveryManId", getDeliveryBoyPassbook);


module.exports = router;
