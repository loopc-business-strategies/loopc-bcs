const mongoose = require('mongoose')
const { createTenantModel } = require('../db/tenantModelProxy')

const accountYearOpeningSchema = new mongoose.Schema(
  {
    financialYear: { type: Number, required: true, index: true },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', required: true },
    accountCode: { type: String, trim: true, default: '' },
    openingBalance: { type: Number, required: true, default: 0 },
    sourceYear: { type: Number, default: null },
  },
  { timestamps: true },
)

accountYearOpeningSchema.index({ financialYear: 1, accountId: 1 }, { unique: true })

module.exports = createTenantModel('AccountYearOpening', accountYearOpeningSchema)
