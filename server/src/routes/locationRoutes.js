const express = require('express');
const router = express.Router();
const { lookupPincodeMetadata, verifyPincodeForLocation } = require('../utils/pincodeValidator');

router.get('/verify-pincode', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { pincode, state, district, city } = req.query;
    const cleanPin = String(pincode || '').replace(/\D/g, '');
    if (!/^[1-9]\d{5}$/.test(cleanPin)) {
      return res.json({
        success: true,
        valid: false,
        matchedState: '',
        matchedDistrict: '',
        matchedCity: '',
        postOffices: [],
        message: 'Pincode must be a valid 6-digit Indian postal code (cannot start with 0).'
      });
    }
    const result = await verifyPincodeForLocation({
      pincode: cleanPin,
      state: state ? String(state) : '',
      district: district ? String(district) : '',
      city: city ? String(city) : ''
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('verify-pincode error:', err);
    return res.status(500).json({ success: false, valid: false, message: 'Failed to verify pincode.' });
  }
});

router.get('/pincode/:pincode', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const cleanPin = String(req.params.pincode || '').replace(/\D/g, '');
    const meta = await lookupPincodeMetadata(cleanPin);
    return res.json({
      success: Boolean(meta.found),
      valid: Boolean(meta.found),
      ...meta
    });
  } catch (err) {
    return res.status(500).json({ success: false, valid: false, message: 'Failed to lookup pincode.' });
  }
});

module.exports = router;
