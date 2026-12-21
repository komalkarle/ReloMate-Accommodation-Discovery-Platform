import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Search, MapPin, Heart, SlidersHorizontal, Sparkles, ArrowRight, ArrowLeft, Star, X, BedDouble, Users, CheckCircle2, Menu, Phone, Navigation, ImageOff, ExternalLink, Plus, Clock3, Building2 } from 'lucide-react';
import './style.css';
import './theme.css';
import './accommodation.css';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8001`;

function getStayName(stay) {
  return stay.propertyName || stay.name || 'Unnamed stay';
}

function getStayArea(stay) {
  return [stay.locality, stay.subLocality, stay.city].filter(Boolean).join(', ');
}

function getStayImage(stay) {
  return Array.isArray(stay.images)
    ? stay.images.find(image => typeof image === 'string' && image.trim())
    : null;
}

function hasVerifiedCoordinates(stay) {
  return stay.isVerified === true &&
    stay.locationAccuracy === 'address' &&
    Number.isFinite(stay.latitude) &&
    Number.isFinite(stay.longitude);
}

function getMapsUrl(stay) {
  const search = hasVerifiedCoordinates(stay)
    ? `${stay.latitude},${stay.longitude}`
    : stay.fullAddress || [getStayName(stay), getStayArea(stay)].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(search)}`;
}

function StayDetails({ stay, onBack }) {
  const images = Array.isArray(stay.images)
    ? stay.images.filter(image => typeof image === 'string' && image.trim())
    : [];
  const rent = stay.monthlyRent ?? stay.monthly_rent;
  const ratingAvailable = stay.rating !== null && stay.rating !== undefined;
  const reviewCountAvailable = stay.reviewCount !== null && stay.reviewCount !== undefined;
  const contactNumber = typeof stay.contactNumber === 'string' ? stay.contactNumber.trim() : '';
  const whatsappNumber = contactNumber.replace(/\D/g, '');
  const accommodationType = stay.accommodationType || stay.kind || 'PG/Hostel';
  const address = stay.fullAddress || getStayArea(stay);

  return <div className="property-detail-page">
    <div className="property-breadcrumb">
      <button onClick={onBack}>Home</button><span>/</span><button onClick={onBack}>Stays</button><span>/</span><span>{getStayName(stay)}</span>
    </div>
    <button className="property-back" onClick={onBack}><ArrowLeft size={17}/> Back to stays</button>

    {images.length > 0
      ? <div className={`property-gallery ${images.length === 1 ? 'single-photo' : ''}`}>
          {images.slice(0, 5).map((image, index) => <img src={image} alt={`${getStayName(stay)} photo ${index + 1}`} key={`${image}-${index}`} loading={index > 0 ? 'lazy' : 'eager'}/>)}
        </div>
      : <div className="property-gallery-empty"><ImageOff size={34}/><span>Property photos haven’t been provided</span></div>}

    <div className="property-detail-layout">
      <div className="property-detail-main">
        <div className="property-title-row">
          <div>
            <span className="kicker">{accommodationType}</span>
            <h1>{getStayName(stay)}</h1>
            <p className="property-location"><MapPin size={17}/>{[stay.locality, stay.city].filter(Boolean).join(', ') || 'Location not listed'}</p>
          </div>
          <span className="property-gender">{stay.genderPreference || 'Gender preference not listed'}</span>
        </div>

        <div className="property-highlights">
          <div><span>Monthly rent</span><b>{rent !== null && rent !== undefined ? `₹${Number(rent).toLocaleString('en-IN')}` : 'Not listed'}</b></div>
          <div><span>Rating</span><b>{ratingAvailable ? <>{stay.rating}{reviewCountAvailable ? ` · ${stay.reviewCount} reviews` : ''}</> : 'Not listed'}</b></div>
          <div><span>Sharing options</span><b>{stay.sharingOptions?.length ? stay.sharingOptions.join(', ') : 'Not listed'}</b></div>
        </div>

        <section className="property-info-section">
          <h2>Amenities</h2>
          {stay.amenities?.length
            ? <div className="property-amenities">{stay.amenities.map(amenity => <span key={amenity}>{amenity}</span>)}</div>
            : <p className="property-missing">No amenities have been listed.</p>}
        </section>

        <section className="property-info-section">
          <h2>Property details</h2>
          <dl className="property-facts">
            <div><dt>Accommodation</dt><dd>{accommodationType}</dd></div>
            <div><dt>Gender preference</dt><dd>{stay.genderPreference || 'Not listed'}</dd></div>
            <div><dt>Locality</dt><dd>{[stay.locality, stay.subLocality, stay.city].filter(Boolean).join(', ') || 'Not listed'}</dd></div>
            <div><dt>Food availability</dt><dd>{stay.foodAvailability || 'Not listed'}</dd></div>
            <div><dt>Listing status</dt><dd>{stay.isVerified ? 'Verified' : 'Not verified by ReloMate'}</dd></div>
          </dl>
        </section>

        <section className="property-info-section property-location-section">
          <h2>Location</h2>
          <p className="property-address"><MapPin size={17}/>{address || 'Address not listed'}</p>
          <a className="match-button maps-button" href={getMapsUrl(stay)} target="_blank" rel="noreferrer">
            <MapPin size={17}/>{hasVerifiedCoordinates(stay) ? 'Open verified location in Google Maps' : 'Search this address in Google Maps'}<ExternalLink size={15}/>
          </a>
          {!hasVerifiedCoordinates(stay) && <p className="property-missing">This opens an address search, not a verified property pin.</p>}
        </section>

        {stay.listingSource && <p className="property-source">Listing source: {stay.listingSource}</p>}
      </div>

      <aside className="property-contact-card">
        <h2>Contact information</h2>
        {contactNumber
          ? <>
              <p>Phone number provided by the listing source:</p>
              <strong className="property-phone">{contactNumber}</strong>
              <a className="match-button full" href={`tel:${contactNumber}`}><Phone size={17}/>Call listing contact</a>
              {whatsappNumber && <a className="property-whatsapp" href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">Open WhatsApp</a>}
            </>
          : <p className="property-missing">No contact number is available for this listing.</p>}
        <p className="property-contact-note">Confirm current rent, availability, and details directly with the property contact.</p>
      </aside>
    </div>
  </div>;
}

const emptyOwnerForm = {
  propertyName: '',
  city: '',
  locality: '',
  subLocality: '',
  fullAddress: '',
  accommodationType: 'PG/Hostel',
  genderPreference: 'Co-ed',
  monthlyRent: '',
  amenities: '',
  sharingOptions: '',
  imageUrl: '',
  foodAvailability: '',
  contactNumber: '',
};

function OwnerDashboard({
  user,
  listings,
  loading,
  error,
  onReload,
  form,
  setForm,
  onSubmit,
  submitting,
  submitError,
}) {
  const pendingCount = listings.filter(listing => listing.publicationStatus === 'pending').length;
  const approvedCount = listings.filter(listing => listing.publicationStatus === 'approved').length;

  return <section className="owner-dashboard" id="owner-dashboard">
    <div className="owner-dashboard-heading">
      <div>
        <span className="kicker">HOSTEL OWNER SPACE</span>
        <h1>Welcome back, <em>{user.name}</em></h1>
        <p>Manage your property listings and submit new stays for review.</p>
      </div>
      <a className="owner-add-link" href="#owner-add-listing"><Plus size={17}/> Add a listing</a>
    </div>

    <div className="owner-summary" aria-label="Listing summary">
      <div><span>My listings</span><strong>{loading ? '—' : listings.length}</strong></div>
      <div><span>Pending review</span><strong>{loading ? '—' : pendingCount}</strong></div>
      <div><span>Approved</span><strong>{loading ? '—' : approvedCount}</strong></div>
    </div>

    <div className="owner-dashboard-grid">
      <form className="owner-panel owner-listing-form" id="owner-add-listing" onSubmit={onSubmit}>
        <div className="owner-panel-heading">
          <span className="owner-panel-icon"><Plus size={18}/></span>
          <div><h2>Add a property</h2><p>New submissions are reviewed before appearing in public search.</p></div>
        </div>
        <label>Property name<input required minLength="3" maxLength="120" value={form.propertyName} onChange={event => setForm(current => ({ ...current, propertyName: event.target.value }))} placeholder="e.g. Sunrise Student Hostel"/></label>
        <div className="owner-form-row">
          <label>City<input required minLength="2" maxLength="80" value={form.city} onChange={event => setForm(current => ({ ...current, city: event.target.value }))} placeholder="Pune"/></label>
          <label>Locality<input required minLength="2" maxLength="80" value={form.locality} onChange={event => setForm(current => ({ ...current, locality: event.target.value }))} placeholder="Shivajinagar"/></label>
        </div>
        <label>Sub-locality <span>(optional)</span><input maxLength="100" value={form.subLocality} onChange={event => setForm(current => ({ ...current, subLocality: event.target.value }))} placeholder="Model Colony"/></label>
        <label>Full address<input required minLength="5" maxLength="300" value={form.fullAddress} onChange={event => setForm(current => ({ ...current, fullAddress: event.target.value }))} placeholder="Street address and area"/></label>
        <div className="owner-form-row">
          <label>Accommodation type<select value={form.accommodationType} onChange={event => setForm(current => ({ ...current, accommodationType: event.target.value }))}><option>PG/Hostel</option><option>PG</option><option>Hostel</option></select></label>
          <label>Gender preference<select value={form.genderPreference} onChange={event => setForm(current => ({ ...current, genderPreference: event.target.value }))}><option>Boys</option><option>Girls</option><option>Co-ed</option></select></label>
        </div>
        <div className="owner-form-row">
          <label>Monthly rent (₹)<input required type="number" min="1" step="1" value={form.monthlyRent} onChange={event => setForm(current => ({ ...current, monthlyRent: event.target.value }))} placeholder="e.g. 12000"/></label>
          <label>Food availability <span>(optional)</span><input maxLength="100" value={form.foodAvailability} onChange={event => setForm(current => ({ ...current, foodAvailability: event.target.value }))} placeholder="e.g. Included"/></label>
        </div>
        <label>Amenities <span>(comma separated)</span><input value={form.amenities} onChange={event => setForm(current => ({ ...current, amenities: event.target.value }))} placeholder="Wi-Fi, Laundry, Security"/></label>
        <label>Sharing options <span>(comma separated)</span><input value={form.sharingOptions} onChange={event => setForm(current => ({ ...current, sharingOptions: event.target.value }))} placeholder="Single, Double sharing"/></label>
        <label>Photo URL <span>(optional; uploads are not available yet)</span><input type="url" value={form.imageUrl} onChange={event => setForm(current => ({ ...current, imageUrl: event.target.value }))} placeholder="https://example.com/property-photo.jpg"/></label>
        <label>Contact number <span>(optional)</span><input type="tel" maxLength="40" value={form.contactNumber} onChange={event => setForm(current => ({ ...current, contactNumber: event.target.value }))} placeholder="Listing contact number"/></label>
        {submitError && <p className="owner-form-error" role="alert">{submitError}</p>}
        <button className="match-button owner-submit-button" type="submit" disabled={submitting}><Plus size={17}/>{submitting ? 'Submitting…' : 'Submit for review'}</button>
      </form>

      <section className="owner-panel owner-listings-panel" id="owner-listings">
        <div className="owner-panel-heading">
          <span className="owner-panel-icon"><Building2 size={18}/></span>
          <div><h2>My properties</h2><p>Only listings submitted from your account are shown here.</p></div>
        </div>
        {loading && <div className="owner-state" role="status">Loading your listings…</div>}
        {!loading && error && <div className="owner-state owner-state-error" role="alert"><p>{error}</p><button className="owner-retry-button" onClick={onReload}>Try again</button></div>}
        {!loading && !error && listings.length === 0 && <div className="owner-state"><Building2 size={27}/><strong>No properties yet</strong><span>Add your first property using the form.</span></div>}
        {!loading && !error && listings.length > 0 && <div className="owner-listing-items">
          {listings.map(listing => {
            const image = getStayImage(listing);
            const status = listing.publicationStatus || 'pending';
            const rent = listing.monthlyRent ?? listing.monthly_rent;
            return <article className="owner-listing-card" key={listing.id}>
              {image ? <img src={image} alt={getStayName(listing)} loading="lazy"/> : <div className="owner-listing-image"><ImageOff size={23}/><span>No photo</span></div>}
              <div className="owner-listing-info">
                <div className="owner-listing-title"><h3>{getStayName(listing)}</h3><span className={`owner-status status-${status}`}>{status}</span></div>
                <p><MapPin size={14}/>{[listing.locality, listing.subLocality, listing.city].filter(Boolean).join(', ') || 'Location not listed'}</p>
                <div className="owner-listing-meta"><span>{listing.accommodationType || listing.kind || 'PG/Hostel'}</span><span>{listing.genderPreference || 'Gender preference not listed'}</span><strong>{rent !== null && rent !== undefined ? `₹${Number(rent).toLocaleString('en-IN')} / month` : 'Rent not listed'}</strong></div>
                {status === 'pending' && <small className="owner-review-note"><Clock3 size={13}/> Awaiting review; not visible in public search.</small>}
                {status === 'rejected' && <small className="owner-review-note">This listing was not approved.</small>}
              </div>
            </article>;
          })}
        </div>}
      </section>
    </div>
  </section>;
}

function App() {
  const [location, setLocation] = useState('Pune');
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [genderFilter, setGenderFilter] = useState('');
  const [budgetFilter, setBudgetFilter] = useState('');
  const [facilityFilters, setFacilityFilters] = useState([]);
  const [listings, setListings] = useState([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [listingsError, setListingsError] = useState('');
  const [reloadListings, setReloadListings] = useState(0);
  const [saved, setSaved] = useState([]);
  const [selected, setSelected] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [ownerListings, setOwnerListings] = useState([]);
  const [ownerListingsLoading, setOwnerListingsLoading] = useState(false);
  const [ownerListingsError, setOwnerListingsError] = useState('');
  const [reloadOwnerListings, setReloadOwnerListings] = useState(0);
  const [ownerForm, setOwnerForm] = useState(emptyOwnerForm);
  const [ownerSubmitting, setOwnerSubmitting] = useState(false);
  const [ownerSubmitError, setOwnerSubmitError] = useState('');
  const [ownerSwitchBusy, setOwnerSwitchBusy] = useState(false);
  const [authMode, setAuthMode] = useState('');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', role: 'seeker' });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [nearby, setNearby] = useState([]);
  const [searchingNearby, setSearchingNearby] = useState(false);
  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/auth/me`, { credentials: 'include' })
      .then(async response => {
        if (response.status === 401) return null;
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Could not verify session.');
        return data.user;
      })
      .then(user => { if (active && user) setAuthUser(user); })
      .catch(() => { if (active) setAuthUser(null); })
      .finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;

    async function loadListings() {
      setLoadingListings(true);
      setListingsError('');
      try {
        const response = await fetch(`${API_BASE_URL}/api/stays?city=Pune`);
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || 'Could not load stays.');
        }
        if (!Array.isArray(data)) {
          throw new Error('The stays API returned an invalid response.');
        }
        if (active) setListings(data);
      } catch (error) {
        if (active) {
          setListingsError(error instanceof Error ? error.message : 'Could not load stays.');
        }
      } finally {
        if (active) setLoadingListings(false);
      }
    }

    loadListings();
    return () => { active = false; };
  }, [reloadListings]);
  useEffect(() => {
    if (authUser?.role !== 'owner') {
      setOwnerListings([]);
      setOwnerListingsLoading(false);
      setOwnerListingsError('');
      return;
    }

    let active = true;
    async function loadOwnerListings() {
      setOwnerListingsLoading(true);
      setOwnerListingsError('');
      try {
        const response = await fetch(`${API_BASE_URL}/api/owner/listings`, { credentials: 'include' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Could not load your listings.');
        if (!Array.isArray(data)) throw new Error('The owner listings API returned an invalid response.');
        if (active) setOwnerListings(data);
      } catch (error) {
        if (active) setOwnerListingsError(error instanceof Error ? error.message : 'Could not load your listings.');
      } finally {
        if (active) setOwnerListingsLoading(false);
      }
    }

    loadOwnerListings();
    return () => { active = false; };
  }, [authUser?.id, authUser?.role, reloadOwnerListings]);
  const availableGenders = useMemo(
    () => [...new Set(listings.map(stay => stay.genderPreference).filter(Boolean))].sort(),
    [listings]
  );
  const availableFacilities = useMemo(
    () => [...new Set(listings.flatMap(stay => stay.amenities || []))].sort(),
    [listings]
  );
  const results = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();
    const locationTerm = location.trim().toLowerCase();
    const maxBudget = budgetFilter === '' ? null : Number(budgetFilter);

    return listings.filter(stay => {
      const name = getStayName(stay);
      const area = getStayArea(stay);
      const searchableText = `${name} ${stay.fullAddress || ''} ${area} ${stay.accommodationType || stay.kind || ''}`.toLowerCase();
      const locationText = `${stay.city || ''} ${stay.locality || ''} ${stay.subLocality || ''} ${stay.fullAddress || ''}`.toLowerCase();
      const rent = stay.monthlyRent ?? stay.monthly_rent;

      return (!searchTerm || searchableText.includes(searchTerm)) &&
        (!locationTerm || locationText.includes(locationTerm)) &&
        (!genderFilter || stay.genderPreference === genderFilter) &&
        (maxBudget === null || (rent !== null && rent !== undefined && Number(rent) <= maxBudget)) &&
        facilityFilters.every(facility => (stay.amenities || []).includes(facility));
    });
  }, [listings, query, location, genderFilter, budgetFilter, facilityFilters]);
  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(''), 2600); };
  const save = (id) => { setSaved(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]); };
  const openAuth = (mode) => {
    setAuthMode(mode);
    setAuthError('');
    setAuthForm({ name: '', email: '', password: '', role: 'seeker' });
  };
  const submitAuth = async (event) => {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/${authMode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(authForm),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Authentication failed.');
      setAuthUser(data.user);
      if (data.user.role === 'owner') setSelected(null);
      setAuthMode('');
      notify(authMode === 'register' ? 'Your account is ready.' : 'You are signed in.');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not connect to the server.');
    } finally {
      setAuthBusy(false);
    }
  };
  const submitOwnerListing = async (event) => {
    event.preventDefault();
    setOwnerSubmitting(true);
    setOwnerSubmitError('');
    const splitValues = value => value.split(',').map(item => item.trim()).filter(Boolean);
    try {
      const response = await fetch(`${API_BASE_URL}/api/owner/listings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          propertyName: ownerForm.propertyName,
          city: ownerForm.city,
          locality: ownerForm.locality,
          subLocality: ownerForm.subLocality,
          fullAddress: ownerForm.fullAddress,
          accommodationType: ownerForm.accommodationType,
          genderPreference: ownerForm.genderPreference,
          monthlyRent: Number(ownerForm.monthlyRent),
          amenities: splitValues(ownerForm.amenities),
          sharingOptions: splitValues(ownerForm.sharingOptions),
          images: ownerForm.imageUrl.trim() ? [ownerForm.imageUrl.trim()] : [],
          foodAvailability: ownerForm.foodAvailability,
          contactNumber: ownerForm.contactNumber,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not submit this property.');
      setOwnerForm(emptyOwnerForm);
      setReloadOwnerListings(attempt => attempt + 1);
      notify('Listing submitted. It will appear publicly after approval.');
    } catch (error) {
      setOwnerSubmitError(error instanceof Error ? error.message : 'Could not connect to the server.');
    } finally {
      setOwnerSubmitting(false);
    }
  };
  const logout = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || 'Could not sign out.');
      }
      setAuthUser(null);
      notify('You are signed out.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not connect to the server.');
    }
  };
  const becomeOwner = async () => {
    setOwnerSwitchBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/become-owner`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not enable owner mode.');
      if (data.user?.role !== 'owner') throw new Error('The server did not enable owner mode.');
      setAuthUser(data.user);
      setSelected(null);
      notify('Owner dashboard enabled.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not connect to the server.');
    } finally {
      setOwnerSwitchBusy(false);
    }
  };
  const toggleFacility = (facility) => {
    setFacilityFilters(current => current.includes(facility)
      ? current.filter(item => item !== facility)
      : [...current, facility]);
  };
  const clearFilters = () => {
    setGenderFilter('');
    setBudgetFilter('');
    setFacilityFilters([]);
  };
  const findNearby = () => {
    if (!navigator.geolocation) return notify('Location search is not supported by this browser.');
    setSearchingNearby(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/nearby-stays?lat=${coords.latitude}&lng=${coords.longitude}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Could not find stays nearby.');
        setNearby(data.places); notify(`${data.places.length} live stays found near you.`);
      } catch (error) { notify(error.message); }
      finally { setSearchingNearby(false); }
    }, () => { setSearchingNearby(false); notify('Allow location access to find hostels near you.'); }, { enableHighAccuracy: true, timeout: 10000 });
  };
  const isOwner = authUser?.role === 'owner';
  return <div>
    <header>
      <a className="brand" href={isOwner ? '#owner-dashboard' : '#top'}><span className="brand-mark">R</span> relo<span>mate</span></a>
      <nav className={menuOpen ? 'open' : ''}>{isOwner ? <><a href="#owner-dashboard">Dashboard</a><a href="#owner-add-listing">Add a listing</a><a href="#owner-listings">My properties</a></> : <><a href="#stays">Find a stay</a><a href="#roommates">Find roommates</a><a href="#how">How it works</a></>}<div className="mobile-auth-actions">{authUser ? <><span>Hi, {authUser.name} · {isOwner ? 'Owner' : 'Seeker'}</span>{!isOwner && <button className="text-button owner-mode-button" disabled={ownerSwitchBusy} onClick={becomeOwner}>{ownerSwitchBusy ? 'Enabling…' : 'Become an owner'}</button>}<button className="text-button" onClick={logout}>Log out</button></> : <><button className="text-button" onClick={() => openAuth('login')}>Log in</button><button className="join" onClick={() => openAuth('register')}>Join ReloMate</button></>}</div></nav>
      <div className="header-actions">{authUser ? <><span className="header-user">Hi, {authUser.name} · {authUser.role}</span>{!isOwner && <button className="text-button owner-mode-button" disabled={ownerSwitchBusy} onClick={becomeOwner}>{ownerSwitchBusy ? 'Enabling…' : 'Become an owner'}</button>}<button className="text-button" onClick={logout}>Log out</button></> : <><button className="text-button" onClick={() => openAuth('login')}>Log in</button><button className="join" onClick={() => openAuth('register')}>Join ReloMate</button></>}</div>
      <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}><Menu size={22}/></button>
    </header>
    <main id={selected ? 'stay-details' : isOwner ? 'owner-main' : 'top'}>
      {authLoading ? <div className="auth-loading" role="status">Checking your account…</div> : selected ? <StayDetails stay={selected} onBack={() => {
        setSelected(null);
        window.setTimeout(() => document.getElementById('stays')?.scrollIntoView({ behavior: 'smooth' }), 0);
      }}/> : isOwner ? <OwnerDashboard
        user={authUser}
        listings={ownerListings}
        loading={ownerListingsLoading}
        error={ownerListingsError}
        onReload={() => setReloadOwnerListings(attempt => attempt + 1)}
        form={ownerForm}
        setForm={setOwnerForm}
        onSubmit={submitOwnerListing}
        submitting={ownerSubmitting}
        submitError={ownerSubmitError}
      /> : <>
      <section className="hero">
        <div className="eyebrow"><Sparkles size={15}/> ACCOMMODATION, MADE HUMAN</div>
        <h1>Find a place.<br/><em>Feel at home.</em></h1>
        <p>Thoughtfully matched stays and compatible roommates for your next chapter.</p>
        <div className="search-panel">
          <div className="field"><MapPin size={20}/><div><label>Where are you moving?</label><input value={location} onChange={e => setLocation(e.target.value)} /></div></div>
          <div className="field"><BedDouble size={20}/><div><label>I'm looking for</label><select><option>PGs and hostels</option></select></div></div>
          <button className="search-button" onClick={() => { document.getElementById('stays').scrollIntoView({behavior:'smooth'}); notify(`Showing stays in ${location}`); }}><Search size={19}/> Search</button>
        </div>
        <div className="trust"><span><CheckCircle2 size={17}/> Verified listings</span><span><CheckCircle2 size={17}/> No broker fees</span><span><CheckCircle2 size={17}/> Built for newcomers</span></div>
        <button className="nearby-button" onClick={findNearby} disabled={searchingNearby}><Navigation size={16}/>{searchingNearby ? 'Finding stays near you…' : 'Find hostels & PGs near me'}</button>
        {nearby.length > 0 && <div className="nearby-results">{nearby.map(place => <article className="nearby-card" key={place.id}>{place.photo ? <img src={place.photo} alt={place.name}/> : <div className="nearby-image-placeholder"><ImageOff size={20}/><span>No photo</span></div>}<div><h3>{place.name}</h3><p><MapPin size={14}/>{place.address}</p><span><Star size={13} fill="currentColor"/> {place.rating || 'New'} {place.reviewCount ? `(${place.reviewCount})` : ''}</span></div><div className="nearby-actions"><a href={place.mapsUrl} target="_blank" rel="noreferrer"><MapPin size={15}/> Map</a>{place.phone && <a href={`tel:${place.phone}`}><Phone size={15}/> Call</a>}</div></article>)}</div>}
      </section>
      <section className="insight-strip"><div><span className="round peach">⌂</span><p><b>12,000+</b><br/>verified stays</p></div><div><span className="round mint">♡</span><p><b>8,500+</b><br/>happy matches</p></div><div><span className="round lavender">✦</span><p><b>4.8 / 5</b><br/>community rated</p></div><blockquote>“Finding my people was just as important as finding my place.” <strong>— Ananya, Bengaluru</strong></blockquote></section>
      <section id="stays" className="discover">
        <div className="section-head"><div><span className="kicker">EXPLORE STAYS</span><h2>Room to <em>settle in.</em></h2><p>Handpicked homes that fit how you live.</p></div><button className="filter" onClick={() => setFilterOpen(!filterOpen)}><SlidersHorizontal size={18}/> Filters</button></div>
        {filterOpen && <div className="filter-box">
          <label className="filter-control">Maximum monthly rent
            <span className="filter-input-wrap">₹<input aria-label="Maximum monthly rent" type="number" min="0" step="500" value={budgetFilter} onChange={event => setBudgetFilter(event.target.value)} placeholder="Any budget"/></span>
          </label>
          <label className="filter-control">Gender preference
            <select value={genderFilter} onChange={event => setGenderFilter(event.target.value)}>
              <option value="">All preferences</option>
              {availableGenders.map(gender => <option key={gender} value={gender}>{gender}</option>)}
            </select>
          </label>
          <fieldset className="facility-filters">
            <legend>Facilities</legend>
            {availableFacilities.length > 0
              ? availableFacilities.map(facility => <label className="facility-option" key={facility}><input type="checkbox" checked={facilityFilters.includes(facility)} onChange={() => toggleFacility(facility)}/>{facility}</label>)
              : <span>No facilities listed.</span>}
          </fieldset>
          <button className="clear-filters" onClick={clearFilters}>Clear filters</button>
          {budgetFilter !== '' && <p className="filter-hint">Listings without a listed rent are excluded when a budget is set.</p>}
        </div>}
        <div className="browse"><Search size={18}/><input aria-label="Search stays by name or location" placeholder="Search by property name or locality" value={query} onChange={e => setQuery(e.target.value)}/><span>{loadingListings ? 'Loading…' : `${results.length} stays`}</span></div>
        {loadingListings && <div className="loading-state" role="status">Loading Pune stays…</div>}
        {!loadingListings && listingsError && <div className="error-state" role="alert"><p>{listingsError}</p><button className="filter" onClick={() => setReloadListings(attempt => attempt + 1)}>Try again</button></div>}
        {!loadingListings && !listingsError && results.length > 0 && <div className="cards">{results.map(item => {
          const image = getStayImage(item);
          const amenities = Array.isArray(item.amenities) ? item.amenities : [];
          const rent = item.monthlyRent ?? item.monthly_rent;
          const area = getStayArea(item);
          const accommodationType = item.accommodationType || item.kind || 'PG/Hostel';
          const mapsLabel = hasVerifiedCoordinates(item) ? 'Navigate to verified pin' : 'Search address on Maps';
          return <article className="stay-card" key={item.id}>
            <div className="image-wrap">
              {image ? <img src={image} alt={getStayName(item)} loading="lazy"/> : <div className="image-placeholder"><ImageOff size={28}/><span>Photo unavailable</span></div>}
              <button aria-label={`Save ${getStayName(item)}`} className={saved.includes(item.id) ? 'save saved' : 'save'} onClick={() => save(item.id)}><Heart size={19} fill={saved.includes(item.id) ? 'currentColor' : 'none'}/></button>
              <span className="pill">{accommodationType}</span>
            </div>
            <div className="card-body">
              {item.rating !== null && item.rating !== undefined && <div className="rating"><Star size={14} fill="currentColor"/> {item.rating} {item.reviewCount !== null && item.reviewCount !== undefined && <span>({item.reviewCount} reviews)</span>}</div>}
              <h3>{getStayName(item)}</h3>
              <p className="area"><MapPin size={15}/>{area || item.fullAddress || 'Location not listed'}</p>
              <div className="tags">{[item.genderPreference, ...amenities].filter(Boolean).slice(0, 4).map(tag => <span key={tag}>{tag}</span>)}</div>
              <div className="card-bottom">
                <div>{rent !== null && rent !== undefined ? <><b>₹{Number(rent).toLocaleString('en-IN')}</b><small> / month</small></> : <b className="unknown-rent">Rent not listed</b>}</div>
                <div className="card-actions">
                  <a className="stay-map-link" href={getMapsUrl(item)} target="_blank" rel="noreferrer" aria-label={`${mapsLabel}: ${getStayName(item)}`}><MapPin size={14}/> Maps</a>
                  <button onClick={() => setSelected(item)}>Details <ArrowRight size={16}/></button>
                </div>
              </div>
            </div>
          </article>;
        })}</div>}
        {!loadingListings && !listingsError && results.length === 0 && <div className="empty">{listings.length === 0 ? 'No Pune stays are available yet.' : 'No stays match these search and filter choices.'}</div>}
      </section>
      <section id="roommates" className="match-section"><div className="match-content"><span className="kicker">ROOMMATE MATCHING</span><h2>More than a<br/><em>shared address.</em></h2><p>Answer a few thoughtful questions, and we'll introduce you to people whose rhythms feel right.</p><div className="match-points"><span>✓ Lifestyle-based matching</span><span>✓ Identity & safety preferences</span><span>✓ Verified profiles</span></div><button className="match-button" onClick={() => notify('Let’s find your people — profile quiz coming up!')}>Find your people <ArrowRight size={18}/></button></div><div className="match-visual"><div className="orbit orbit-one"></div><div className="orbit orbit-two"></div><div className="person person-one">🧑🏽‍💻</div><div className="person person-two">👩🏻‍🎨</div><div className="person person-three">🧑🏾‍🍳</div><div className="match-bubble"><Users size={20}/><b>92% match</b><span>with your vibe</span></div></div></section>
      <section id="how" className="how"><span className="kicker">HOW RELOMATE WORKS</span><h2>Move with confidence.</h2><div className="steps"><div><b>01</b><h3>Tell us your move</h3><p>Share your city, budget and what home means to you.</p></div><div><b>02</b><h3>Explore your options</h3><p>Browse stays and people selected around your needs.</p></div><div><b>03</b><h3>Make it yours</h3><p>Connect directly, visit confidently, and move in happily.</p></div></div></section>
      </>}
    </main>
    <footer><a className="brand" href={isOwner ? '#owner-dashboard' : '#top'}><span className="brand-mark">R</span> relo<span>mate</span></a><p>Better moves begin here.</p><span>© 2026 ReloMate</span></footer>
    {toast && <div className="toast"><CheckCircle2 size={19}/>{toast}</div>}
    {authMode && <div className="modal-backdrop" onClick={() => !authBusy && setAuthMode('')}><div className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title" onClick={event => event.stopPropagation()}>
      <button className="close" aria-label="Close authentication dialog" disabled={authBusy} onClick={() => setAuthMode('')}><X/></button>
      <span className="kicker">{authMode === 'register' ? 'CREATE YOUR ACCOUNT' : 'WELCOME BACK'}</span>
      <h2 id="auth-modal-title">{authMode === 'register' ? 'Join ReloMate' : 'Log in'}</h2>
      <p className="auth-intro">{authMode === 'register' ? 'Create an account to get started.' : 'Sign in to your ReloMate account.'}</p>
      <form className="auth-form" onSubmit={submitAuth}>
        {authMode === 'register' && <label>Name<input autoComplete="name" required minLength="2" maxLength="80" value={authForm.name} onChange={event => setAuthForm(form => ({ ...form, name: event.target.value }))}/></label>}
        <label>Email<input type="email" autoComplete="email" required maxLength="254" value={authForm.email} onChange={event => setAuthForm(form => ({ ...form, email: event.target.value }))}/></label>
        <label>Password<input type="password" autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} required minLength="8" maxLength="72" value={authForm.password} onChange={event => setAuthForm(form => ({ ...form, password: event.target.value }))}/><small>Use at least 8 characters.</small></label>
        {authMode === 'register' && <label>Account type<select value={authForm.role} onChange={event => setAuthForm(form => ({ ...form, role: event.target.value }))}><option value="seeker">Student / accommodation seeker</option><option value="owner">Hostel owner</option></select></label>}
        {authError && <p className="auth-error" role="alert">{authError}</p>}
        <button className="match-button full" type="submit" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'register' ? 'Create account' : 'Log in'}</button>
      </form>
      <p className="auth-switch">{authMode === 'register' ? 'Already have an account?' : 'New to ReloMate?'} <button className="text-button" onClick={() => openAuth(authMode === 'register' ? 'login' : 'register')}>{authMode === 'register' ? 'Log in' : 'Create an account'}</button></p>
    </div></div>}
  </div>
}
createRoot(document.getElementById('root')).render(<App/>);
