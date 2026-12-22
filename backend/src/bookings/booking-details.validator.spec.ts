import { BadRequestException } from '@nestjs/common';
import {
  getBookingFormKind,
  validateAndFormatBookingDetails,
} from './booking-details.validator.js';

describe('validateAndFormatBookingDetails', () => {
  it('maps category slugs to the expected dynamic form types', () => {
    expect(getBookingFormKind('bulk-material-delivery')).toBe('construction');
    expect(getBookingFormKind('electrician')).toBe('repair');
    expect(getBookingFormKind('events-weddings')).toBe('events');
    expect(getBookingFormKind('home-tutors-quran')).toBe('tutor');
    expect(getBookingFormKind('hostels-accommodation')).toBe('accommodation');
    expect(getBookingFormKind('real-estate-property')).toBe('accommodation');
    expect(getBookingFormKind('car-rental-movers')).toBe('general');
  });

  it('validates and formats construction, repair, events, tutor, accommodation, and general details', () => {
    expect(
      validateAndFormatBookingDetails('bulk-material-delivery', {
        material_quantity: '1,000 bricks, 50 cement bags',
        delivery_date: '2026-12-28',
        additional_instructions: 'Unload near main gate',
      }),
    ).toEqual({
      sanitizedDetails: {
        material_quantity: '1,000 bricks, 50 cement bags',
        delivery_date: '2026-12-28',
        additional_instructions: 'Unload near main gate',
      },
      summaryDescription:
        'Material: 1,000 bricks, 50 cement bags · Delivery Date: 2026-12-28 · Notes: Unload near main gate',
    });

    expect(
      validateAndFormatBookingDetails('electrician', {
        work_details: 'Breaker tripping',
        urgency: 'urgent',
      }),
    ).toEqual({
      sanitizedDetails: {
        work_details: 'Breaker tripping',
        urgency: 'urgent',
      },
      summaryDescription: 'Breaker tripping · Urgency: Urgent',
    });

    expect(
      validateAndFormatBookingDetails('events-weddings', {
        event_details: 'Walima Catering',
        event_date: '2027-01-10',
        guest_count: 200,
      }).summaryDescription,
    ).toBe('Walima Catering · Date: 2027-01-10 · Guests: 200');

    expect(
      validateAndFormatBookingDetails('home-tutors-quran', {
        subject: 'Nazra Quran',
        class_grade: 'Grade 4',
        teaching_mode: 'home_visit',
      }).summaryDescription,
    ).toBe('Subject: Nazra Quran · Class: Grade 4 · Mode: Home Visit');

    expect(
      validateAndFormatBookingDetails('hostels-accommodation', {
        move_in_date: '2027-01-01',
        duration_or_checkout: '6 months',
        property_type: 'Single Room',
        guests_count: 1,
      }).summaryDescription,
    ).toBe(
      'Single Room · Move-in: 2027-01-01 · Duration: 6 months · Occupants: 1',
    );
  });

  it('rejects invalid or missing dynamic form fields', () => {
    expect(() =>
      validateAndFormatBookingDetails('bulk-material-delivery', {
        material_quantity: '',
        delivery_date: '2026-12-28',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateAndFormatBookingDetails('electrician', {
        work_details: 'Fix switch',
        urgency: 'immediately',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateAndFormatBookingDetails('events-weddings', {
        event_details: 'Dinner',
        event_date: 'not-a-date',
        guest_count: 0,
      }),
    ).toThrow(BadRequestException);
  });
});
