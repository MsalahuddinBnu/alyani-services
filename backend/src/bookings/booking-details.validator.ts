import { BadRequestException } from '@nestjs/common';

export type BookingFormKind =
  | 'construction'
  | 'repair'
  | 'events'
  | 'tutor'
  | 'accommodation'
  | 'general';

const REPAIR_SLUGS = new Set([
  'electrician',
  'plumber',
  'ac-technician',
  'appliance-repair',
  'carpenter',
  'painter',
  'deep-cleaning',
  'pest-control',
]);

const ACCOMMODATION_SLUGS = new Set([
  'hostels-accommodation',
  'real-estate-property',
]);

export function getBookingFormKind(categorySlug: string): BookingFormKind {
  if (categorySlug === 'bulk-material-delivery') return 'construction';
  if (REPAIR_SLUGS.has(categorySlug)) return 'repair';
  if (categorySlug === 'events-weddings') return 'events';
  if (categorySlug === 'home-tutors-quran') return 'tutor';
  if (ACCOMMODATION_SLUGS.has(categorySlug)) return 'accommodation';
  return 'general';
}

function requireNonEmptyString(
  details: Record<string, unknown>,
  field: string,
  label: string,
): string {
  const value = details[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(`${label} is required for this service.`);
  }
  return value.trim().slice(0, 1000);
}

function optionalString(
  details: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = details[field];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 1000) : undefined;
}

function requirePositiveInt(
  details: Record<string, unknown>,
  field: string,
  label: string,
): number {
  const raw = details[field];
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100000) {
    throw new BadRequestException(
      `${label} must be a whole number of at least 1.`,
    );
  }
  return parsed;
}

function requireDateString(
  details: Record<string, unknown>,
  field: string,
  label: string,
): string {
  const value = requireNonEmptyString(details, field, label);
  if (Number.isNaN(Date.parse(value))) {
    throw new BadRequestException(`${label} must be a valid date.`);
  }
  return value;
}

export function validateAndFormatBookingDetails(
  categorySlug: string,
  rawDetails: Record<string, unknown>,
): {
  sanitizedDetails: Record<string, string | number>;
  summaryDescription: string;
} {
  const formKind = getBookingFormKind(categorySlug);

  if (formKind === 'construction') {
    const materialQuantity = requireNonEmptyString(
      rawDetails,
      'material_quantity',
      'Material & Quantity',
    );
    const deliveryDate = requireDateString(
      rawDetails,
      'delivery_date',
      'Delivery Date',
    );
    const instructions = optionalString(rawDetails, 'additional_instructions');
    const sanitizedDetails: Record<string, string | number> = {
      material_quantity: materialQuantity,
      delivery_date: deliveryDate,
      ...(instructions ? { additional_instructions: instructions } : {}),
    };
    const parts = [
      `Material: ${materialQuantity}`,
      `Delivery Date: ${deliveryDate}`,
      ...(instructions ? [`Notes: ${instructions}`] : []),
    ];
    return { sanitizedDetails, summaryDescription: parts.join(' · ') };
  }

  if (formKind === 'repair') {
    const workDetails = requireNonEmptyString(
      rawDetails,
      'work_details',
      'Work Details',
    );
    const urgencyRaw = requireNonEmptyString(
      rawDetails,
      'urgency',
      'Urgency',
    ).toLowerCase();
    if (urgencyRaw !== 'normal' && urgencyRaw !== 'urgent') {
      throw new BadRequestException(
        'Urgency must be either "normal" or "urgent".',
      );
    }
    const notes = optionalString(rawDetails, 'optional_notes');
    const sanitizedDetails: Record<string, string | number> = {
      work_details: workDetails,
      urgency: urgencyRaw,
      ...(notes ? { optional_notes: notes } : {}),
    };
    const parts = [
      workDetails,
      `Urgency: ${urgencyRaw === 'urgent' ? 'Urgent' : 'Normal'}`,
      ...(notes ? [`Notes: ${notes}`] : []),
    ];
    return { sanitizedDetails, summaryDescription: parts.join(' · ') };
  }

  if (formKind === 'events') {
    const eventDetails = requireNonEmptyString(
      rawDetails,
      'event_details',
      'Event Details',
    );
    const eventDate = requireDateString(
      rawDetails,
      'event_date',
      'Event Date',
    );
    const guestCount = requirePositiveInt(
      rawDetails,
      'guest_count',
      'Guest Count',
    );
    const sanitizedDetails: Record<string, string | number> = {
      event_details: eventDetails,
      event_date: eventDate,
      guest_count: guestCount,
    };
    return {
      sanitizedDetails,
      summaryDescription: `${eventDetails} · Date: ${eventDate} · Guests: ${guestCount}`,
    };
  }

  if (formKind === 'tutor') {
    const subject = requireNonEmptyString(rawDetails, 'subject', 'Subject');
    const classGrade = requireNonEmptyString(
      rawDetails,
      'class_grade',
      'Class/Grade',
    );
    const teachingMode = requireNonEmptyString(
      rawDetails,
      'teaching_mode',
      'Teaching Mode',
    ).toLowerCase();
    if (teachingMode !== 'home_visit' && teachingMode !== 'online') {
      throw new BadRequestException(
        'Teaching Mode must be either "home_visit" or "online".',
      );
    }
    const sanitizedDetails: Record<string, string | number> = {
      subject,
      class_grade: classGrade,
      teaching_mode: teachingMode,
    };
    const modeLabel = teachingMode === 'online' ? 'Online' : 'Home Visit';
    return {
      sanitizedDetails,
      summaryDescription: `Subject: ${subject} · Class: ${classGrade} · Mode: ${modeLabel}`,
    };
  }

  if (formKind === 'accommodation') {
    const moveInDate = requireDateString(
      rawDetails,
      'move_in_date',
      'Check-in / Move-in Date',
    );
    const durationOrCheckout = requireNonEmptyString(
      rawDetails,
      'duration_or_checkout',
      'Duration / Check-out Date',
    );
    const propertyType = requireNonEmptyString(
      rawDetails,
      'property_type',
      'Room/Property Type',
    );
    const guestsCount = requirePositiveInt(
      rawDetails,
      'guests_count',
      'Number of Guests/Family Members',
    );
    const sanitizedDetails: Record<string, string | number> = {
      move_in_date: moveInDate,
      duration_or_checkout: durationOrCheckout,
      property_type: propertyType,
      guests_count: guestsCount,
    };
    return {
      sanitizedDetails,
      summaryDescription: `${propertyType} · Move-in: ${moveInDate} · Duration: ${durationOrCheckout} · Occupants: ${guestsCount}`,
    };
  }

  const serviceDetails = requireNonEmptyString(
    rawDetails,
    'service_details',
    'Service Details',
  );
  const preferredTime = requireNonEmptyString(
    rawDetails,
    'preferred_time',
    'Preferred Time',
  );
  const sanitizedDetails: Record<string, string | number> = {
    service_details: serviceDetails,
    preferred_time: preferredTime,
  };
  return {
    sanitizedDetails,
    summaryDescription: `${serviceDetails} · Preferred Time: ${preferredTime}`,
  };
}
