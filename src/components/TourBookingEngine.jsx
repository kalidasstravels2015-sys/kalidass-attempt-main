import React from 'react';
import BookingEngine from './BookingEngine.jsx';

/**
 * Unified Tour Booking Engine:
 * Delegates to the Kalidass Transparent Tariff BookingEngine component.
 * Automatically hides destination input for fixed temple tour packages.
 */
export default function TourBookingEngine({
  serviceSlug = 'tirupati-package',
  serviceTitle = '',
  customConfig = null,
  pickupPlaceholder = 'Enter doorstep pickup address / area in Chennai (e.g. T. Nagar, Airport)',
  hideDestination = undefined,
  forceEmptyLocations = true,
  ...restProps
}) {
  const slug = (serviceSlug || '').toLowerCase();
  const isFixedTour = hideDestination !== undefined ? hideDestination : Boolean(
    slug.includes('tirupati') ||
    slug.includes('kanchipuram') ||
    slug.includes('thiruvannamalai') ||
    slug.includes('navagraha') ||
    slug.includes('kumbakonam') ||
    slug.includes('rameswaram') ||
    slug.includes('sabarimala') ||
    slug.includes('chidambaram') ||
    slug.includes('vellore') ||
    slug.includes('tiruchendur') ||
    slug.includes('thirukadaiyur') ||
    slug.includes('velankanni') ||
    slug.includes('srikalahasti') ||
    slug.includes('kanipakam') ||
    slug.includes('palani') ||
    slug.includes('madurai') ||
    slug.includes('pondicherry') ||
    slug.includes('yelagiri') ||
    slug.includes('yercaud') ||
    slug.includes('munnar') ||
    slug.includes('coorg') ||
    slug.includes('ooty') ||
    slug.includes('kodaikanal') ||
    slug.includes('mysore') ||
    slug.includes('trichy') ||
    slug.includes('hogenakkal') ||
    slug.includes('kolli-hills') ||
    slug.includes('valparai') ||
    slug.includes('pollachi') ||
    slug.includes('courtallam') ||
    slug.includes('wayanad') ||
    slug.includes('thekkady') ||
    slug.includes('alleppey') ||
    slug.includes('kanyakumari') ||
    slug.includes('thanjavur') ||
    slug.includes('karaikudi') ||
    slug.includes('coimbatore') ||
    slug.includes('salem') ||
    slug.includes('erode') ||
    slug.includes('tirunelveli') ||
    slug.includes('kochi') ||
    slug.includes('vijayawada') ||
    slug.includes('hyderabad') ||
    slug.includes('nellore') ||
    slug.includes('mahabalipuram') ||
    slug.includes('chennai-city')
  );

  const isChennaiSightseeing =
    slug.includes('chennai-city') || slug.includes('one-day-chennai');

  return (
    <div id="tour-booking-engine" className="w-full">
      <BookingEngine
        initialTab={isChennaiSightseeing ? 'local' : 'outstation'}
        allowedTabs={isChennaiSightseeing ? ['local'] : ['outstation']}
        initialLocalPackage={isChennaiSightseeing ? 'local_12hr_pkg' : ''}
        showTabs={false}
        showPopularChips={false}
        forceEmptyLocations={forceEmptyLocations}
        lockDestination={false}
        hideDestination={isFixedTour}
        pickupPlaceholder={pickupPlaceholder}
        serviceSlug={serviceSlug}
        serviceTitle={serviceTitle}
        variant="card"
        showHeader={false}
        {...restProps}
      />
    </div>
  );
}
