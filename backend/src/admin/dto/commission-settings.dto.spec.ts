import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateCommissionSettingsDto } from './update-commission-settings.dto.js';
import { UpdateProviderCommissionLimitsDto } from './update-provider-commission-limits.dto.js';

describe('commission limit DTOs', () => {
  it('preserves null so global limits can be disabled', () => {
    const update = plainToInstance(UpdateCommissionSettingsDto, {
      commission_block_limit_pkr: null,
      commission_block_limit_picked_count: null,
    });

    expect(update.commission_block_limit_pkr).toBeNull();
    expect(update.commission_block_limit_picked_count).toBeNull();
    expect(validateSync(update)).toHaveLength(0);
  });

  it('preserves null so provider limits can inherit global settings', () => {
    const update = plainToInstance(UpdateProviderCommissionLimitsDto, {
      commission_block_limit_pkr: null,
      commission_block_limit_picked_count: null,
    });

    expect(update.commission_block_limit_pkr).toBeNull();
    expect(update.commission_block_limit_picked_count).toBeNull();
    expect(validateSync(update)).toHaveLength(0);
  });

  it('does not accept null as a flat lead fee', () => {
    const update = plainToInstance(UpdateCommissionSettingsDto, {
      flat_lead_fee_pkr: null,
    });

    expect(validateSync(update).length).toBeGreaterThan(0);
  });
});
