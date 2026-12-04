'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Building,
  Building2,
  FileEdit,
  Layout,
  Upload,
  Search,
  Check,
  Laptop,
  Tablet,
  Smartphone,
  ExternalLink,
  MapPin,
  Layers,
  Loader2,
  Plus,
  Trash2,
  Image as ImageIcon,
  Video,
  ArrowUp,
  Compass,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  FileText,
  RotateCcw,
  Eye,
  EyeOff,
  Calculator,
  SlidersHorizontal
} from 'lucide-react';
import { HomepageSectionItem } from './types';
import { CATEGORY_OPTIONS } from '@/lib/categories-data';
import { BusinessPurposesMultiSelect } from './BusinessPurposesMultiSelect';
import { PriceInputWithSuggestions } from './PriceInputWithSuggestions';
import { CategoryTagSelector } from './CategoryTagSelector';
import {
  parseDossierData,
  embedDossierData,
  formatPropertyDescription,
  getDefaultHighlights,
  getDefaultConnectivity,
  PRESET_AMENITIES
} from '@/lib/dossier-parser';
import { parseAndNormalizeVideoUrl } from '@/lib/video-utils';
import { parseIndianPriceToNumber, formatIndianPrice } from '@/lib/price-utils';
import { PropertyAllFieldsForm, PropertyFieldHiderPanel, useDynamicPropertySchema } from './PropertyAllFieldsForm';
import {
  ExtendedPropertyFields,
  EMPTY_EXTENDED_FIELDS,
  extractExtendedFields,
  buildExtendedDossierPatch,
  extractDynamicColumnValues,
  normalizeHiddenFieldsList
} from '@/lib/property-fields-sync';

// ================= SHARED IMAGE UPLOAD HELPERS =================
async function compressImageIfNeeded(file: File): Promise<File> {
  // Compress raster images > 500 KB so uploads always stay comfortably below Nginx 1MB defaults
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.size <= 500 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size < file.size) {
            const baseName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'photo';
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          } else {
            resolve(file);
          }
        },
        'image/jpeg',
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function extractImageFromPasteOrDrop(e: React.ClipboardEvent | React.DragEvent): File | null {
  if ('clipboardData' in e && e.clipboardData?.items) {
    for (let i = 0; i < e.clipboardData.items.length; i++) {
      const item = e.clipboardData.items[i];
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) return f;
      }
    }
  }
  if ('dataTransfer' in e && e.dataTransfer?.files) {
    for (let i = 0; i < e.dataTransfer.files.length; i++) {
      const f = e.dataTransfer.files[i];
      if (f.type.startsWith('image/')) return f;
    }
  }
  return null;
}

async function uploadPropertyPhoto(
  rawFile: File,
  propertyId: string | number,
  onPreview: (dataUrl: string) => void
): Promise<string | null> {
  const file = await compressImageIfNeeded(rawFile);
  let finishedServerUpload = false;

  const reader = new FileReader();
  reader.onloadend = () => {
    if (!finishedServerUpload && typeof reader.result === 'string') {
      onPreview(reader.result);
    }
  };
  reader.readAsDataURL(file);

  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('propertyId', String(propertyId));
    const res = await fetch('/api/admin/upload-image', {
      method: 'POST',
      body: formData,
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data.url) {
        finishedServerUpload = true;
        return data.url as string;
      }
    }
  } catch (err) {
    console.warn('Direct multipart upload failed, keeping data URL fallback:', err);
  }
  return null;
}

// ================= EDIT SECTION MODAL =================
export function EditSectionModal({
  section,
  isOpen,
  onClose,
  onSave
}: {
  section: HomepageSectionItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: HomepageSectionItem) => void;
}) {
  const [formData, setFormData] = useState<HomepageSectionItem | null>(null);

  useEffect(() => {
    if (section) setFormData({ ...section });
  }, [section]);

  if (!isOpen || !formData) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-zinc-200 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
          <div>
            <h3 className="font-bold text-zinc-900 text-base">Edit Homepage Section</h3>
            <p className="text-xs text-zinc-500">Configure section title, metadata tag and visibility</p>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-zinc-700 mb-1">Section Title</label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-zinc-700 mb-1">Badge Tag</label>
              <input
                type="text"
                value={formData.tag}
                onChange={(e) => setFormData({ ...formData, tag: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400 uppercase font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-zinc-700 mb-1">Tag Styling</label>
              <select
                value={formData.tagVariant || 'default'}
                onChange={(e) => setFormData({ ...formData, tagVariant: e.target.value as any })}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
              >
                <option value="default">Default Neutral</option>
                <option value="amber">Amber / Pinned</option>
                <option value="blue">Blue / Locations</option>
                <option value="emerald">Emerald / Active</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1">Subtitle / Headline Summary</label>
            <textarea
              rows={3}
              value={formData.subtitle}
              onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
              className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="font-medium text-zinc-700">Display on Public Website</span>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, isActive: !formData.isActive })}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${formData.isActive ? 'bg-zinc-900' : 'bg-zinc-300'
                }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${formData.isActive ? 'translate-x-4' : 'translate-x-0'
                  }`}
              />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-100">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 rounded-lg transition"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onSave(formData);
              onClose();
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-black hover:bg-zinc-800 rounded-lg transition shadow-xs"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

// ================= ADD PROPERTY MODAL =================
export function AddPropertyModal({
  isOpen,
  onClose,
  onAdd,
  availableLocations = [],
  availablePropertyTypes = []
}: {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (property: any) => void;
  availableLocations?: { name: string }[];
  availablePropertyTypes?: { name: string }[];
}) {
  const [name, setName] = useState('');
  const [developer, setDeveloper] = useState('ANV Signature Collection');
  const [location, setLocation] = useState('Baner, Pune');
  const [price, setPrice] = useState('₹1.85 Cr');
  const [bhk, setBhk] = useState('Office Space');
  const [customConfig, setCustomConfig] = useState('');
  const [isCustomConfig, setIsCustomConfig] = useState(false);
  const [sqft, setSqft] = useState('1,250 Sq.Ft.');
  const [status, setStatus] = useState('Under-Construction');
  const [availableUnits, setAvailableUnits] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>(['']);
  const [videoUrl, setVideoUrl] = useState('');
  const [listingType, setListingType] = useState<'Buy' | 'Rent'>('Buy');
  const [publishOnWebsite, setPublishOnWebsite] = useState(true);
  const [selectedPurposes, setSelectedPurposes] = useState<(number | string)[]>([]);
  const [hideName, setHideName] = useState(false);
  const [hidePrice, setHidePrice] = useState(false);
  const [hideRera, setHideRera] = useState(false);
  const [hideComplianceTab, setHideComplianceTab] = useState(false);
  const [hideCostSheet, setHideCostSheet] = useState(false);
  const [hideAmenities, setHideAmenities] = useState(false);
  const [hideDirectContact, setHideDirectContact] = useState(true);
  const [hideBreadcrumbs, setHideBreadcrumbs] = useState(true);
  const [reraNumber, setReraNumber] = useState('');
  const [rpsStatus, setRpsStatus] = useState('100% Clear Title • Zero Encumbrances');
  const [isAiStructuring, setIsAiStructuring] = useState(false);
  const [uploadingSlots, setUploadingSlots] = useState<{ [key: number]: boolean }>({});
  const [showAllExtendedFields, setShowAllExtendedFields] = useState(false);
  const [extendedFields, setExtendedFields] = useState<ExtendedPropertyFields>({ ...EMPTY_EXTENDED_FIELDS });
  const dynamicSchemaColumns = useDynamicPropertySchema(isOpen);
  const [dynamicValues, setDynamicValues] = useState<Record<string, string>>({});
  const [hiddenFields, setHiddenFields] = useState<string[]>([]);

  const handleAiStandardize = async () => {
    if (!description.trim()) {
      alert('Please enter or paste property description text first.');
      return;
    }
    setIsAiStructuring(true);
    try {
      const res = await fetch('/api/properties/standardize-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawDescription: description,
          context: {
            title: name,
            location,
            price,
            sqft,
            bhk,
            status,
            developer,
            suitableFor: selectedPurposes
          }
        })
      });
      const data = await res.json();
      if (data?.success && data.standardizedDescription) {
        setDescription(data.standardizedDescription);
      } else {
        setDescription(formatPropertyDescription(description));
      }
    } catch {
      setDescription(formatPropertyDescription(description));
    } finally {
      setIsAiStructuring(false);
    }
  };

  if (!isOpen) return null;

  const isUploadingAny = Object.keys(uploadingSlots).length > 0;

  const handleAddImageSlot = () => setImages((prev) => [...prev, '']);
  const handleRemoveImageSlot = (index: number) => {
    setImages((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [''];
    });
  };
  const handleImageChange = (index: number, val: string) => {
    setImages((prev) => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };
  const handleMakeCover = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const item = prev[index];
      const rest = prev.filter((_, i) => i !== index);
      return [item, ...rest];
    });
  };
  const handleFileUpload = async (index: number, file: File) => {
    setUploadingSlots((prev) => ({ ...prev, [index]: true }));
    try {
      const uploadedUrl = await uploadPropertyPhoto(file, 'new', (previewUrl) => {
        handleImageChange(index, previewUrl);
      });
      if (uploadedUrl) {
        handleImageChange(index, uploadedUrl);
      }
    } finally {
      setUploadingSlots((prev) => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
    }
  };

  const handleMultipleFileUpload = (files: File[]) => {
    if (files.length === 0) return;
    const targetIndices: number[] = [];
    const nextImages = [...images];
    for (const file of files) {
      const emptyIdx = nextImages.findIndex((img) => !img);
      if (emptyIdx >= 0) {
        nextImages[emptyIdx] = '__pending__';
        targetIndices.push(emptyIdx);
      } else {
        targetIndices.push(nextImages.length);
        nextImages.push('__pending__');
      }
    }
    setImages(nextImages.map((v) => (v === '__pending__' ? '' : v)));
    files.forEach((file, idx) => {
      handleFileUpload(targetIndices[idx], file);
    });
  };

  const handleImagePasteOrDrop = (e: React.ClipboardEvent | React.DragEvent, targetIndex?: number) => {
    const file = extractImageFromPasteOrDrop(e);
    if (file) {
      e.preventDefault();
      e.stopPropagation();
      if (targetIndex !== undefined) {
        handleFileUpload(targetIndex, file);
      } else {
        handleMultipleFileUpload([file]);
      }
      return true;
    }
    return false;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-3.5 sm:p-6 border border-zinc-200 shadow-xl space-y-3 sm:space-y-4 max-h-[95vh] sm:max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100 shrink-0">
          <div className="flex items-center gap-2">
            <Building className="w-5 h-5 text-amber-800" />
            <div>
              <h3 className="font-bold text-zinc-900 text-base">Add Luxury Property / Product</h3>
              <p className="text-[11px] text-zinc-500">Provide real details, multiple gallery photos, and walkthrough video</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5 text-xs overflow-y-auto pr-1 flex-1">
          {/* Listing Purpose Tab: Buy vs Rent */}
          <div>
            <label className="block font-semibold text-zinc-800 mb-1.5">Listing Purpose / Intent *</label>
            <div className="flex items-center gap-2 p-1.5 bg-zinc-100 rounded-xl border border-zinc-200">
              <button
                type="button"
                onClick={() => setListingType('Buy')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${listingType === 'Buy'
                    ? 'bg-amber-500 text-zinc-950 shadow-sm font-black'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                  }`}
              >
                <span>🏠 For Buy / Sale</span>
              </button>
              <button
                type="button"
                onClick={() => setListingType('Rent')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${listingType === 'Rent'
                    ? 'bg-amber-500 text-zinc-950 shadow-sm font-black'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                  }`}
              >
                <span>🔑 For Rent / Lease</span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block font-semibold text-zinc-800">Property Name *</label>
              <button
                type="button"
                onClick={() => setHideName(!hideName)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold transition border cursor-pointer ${hideName
                    ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                    : 'bg-zinc-100 text-zinc-600 border-zinc-200 hover:bg-zinc-200'
                  }`}
                title="Toggle hiding property name from public visitors"
              >
                {hideName ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5 text-zinc-500" />}
                <span>{hideName ? 'Name Hidden (Confidential)' : 'Hide Name'}</span>
              </button>
            </div>
            <input
              type="text"
              placeholder="e.g. The Lumina Sky Penthouse / Commercial Office Suite"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
            />
            {hideName && (
              <p className="mt-1 text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                🔒 Public customers will see <strong>"Confidential Property"</strong> instead of the actual name.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-zinc-700 mb-1">Developer</label>
              <input
                type="text"
                value={developer}
                onChange={(e) => setDeveloper(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
              />
            </div>
            <div>
              <label className="block font-medium text-zinc-700 mb-1">
                Location / Locality (Pick or Type New)
              </label>
              <input
                type="text"
                list="admin-available-locations"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Koregaon Park, Baner, Viman Nagar"
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
              />
              <datalist id="admin-available-locations">
                {availableLocations.map((l, i) => (
                  <option key={i} value={l.name} />
                ))}
                <option value="Koregaon Park, Pune" />
                <option value="Baner, Pune" />
                <option value="Balewadi, Pune" />
                <option value="Kalyani Nagar, Pune" />
                <option value="Bavdhan, Pune" />
                <option value="Mahalunge, Pune" />
                <option value="Shivajinagar, Pune" />
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-zinc-800">
                  {listingType === 'Rent' ? 'Rent (₹ / Month) *' : 'Sale Price (₹) *'}
                </label>
                <button
                  type="button"
                  onClick={() => setHidePrice(!hidePrice)}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold transition border cursor-pointer ${hidePrice
                      ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                      : 'bg-zinc-100 text-zinc-600 border-zinc-200 hover:bg-zinc-200'
                    }`}
                  title="Toggle hiding price from public visitors"
                >
                  {hidePrice ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5 text-zinc-500" />}
                  <span>{hidePrice ? 'Price Hidden' : 'Hide Price'}</span>
                </button>
              </div>
              <PriceInputWithSuggestions
                value={price}
                onChange={setPrice}
                listingType={listingType}
                placeholder={listingType === 'Rent' ? 'e.g. ₹45,000 / month' : 'e.g. ₹1.85 Cr'}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
              />
              {hidePrice && (
                <p className="mt-1 text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                  🔒 Customers will see <strong>"Price on Request"</strong> on website.
                </p>
              )}
            </div>
            <div>
              <label className="block font-semibold text-zinc-800 mb-1">
                Category / Configuration *
              </label>
              <CategoryTagSelector
                value={bhk}
                placeholder="-- Choose Category / Configuration --"
                onChange={(val) => {
                  setBhk(val);
                  setCustomConfig(val);
                  setIsCustomConfig(false);
                }}
                onTagSelected={(tag) => {
                  if (tag === 'PreLaunch') {
                    setStatus('Pre-Launch');
                  } else if (tag === 'Preleased') {
                    setStatus('Ready to Move');
                  } else if (tag === 'New') {
                    setStatus('Ready to Move');
                  }
                }}
              />
            </div>
            <div>
              <label className="block font-medium text-zinc-700 mb-1">Carpet Area</label>
              <input
                type="text"
                value={sqft}
                onChange={(e) => setSqft(e.target.value)}
                placeholder="e.g. 1,250 Sq.Ft."
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-zinc-700 mb-1">Possession Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400 bg-white"
              >
                <option value="Ready to Move">Ready to Move</option>
                <option value="Under-Construction">Under-Construction</option>
                <option value="Newly Launched">Newly Launched</option>
                <option value="Pre-Launch">Pre-Launch</option>
                <option value="Draft">Draft (Unpublished)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-zinc-700 mb-1">Available Units</label>
              <input
                type="text"
                value={availableUnits}
                onChange={(e) => setAvailableUnits(e.target.value)}
                placeholder="e.g. 5 Units / 3 Offices"
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400"
              />
            </div>
          </div>

          {/* MahaRERA & Title Clearance (Add) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-zinc-50 rounded-xl border border-zinc-200">
            <div>
              <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">
                MahaRERA Registration ID (leave blank if unassigned)
              </label>
              <input
                type="text"
                value={reraNumber}
                onChange={(e) => setReraNumber(e.target.value)}
                placeholder="e.g. PRM/PUN/... (or leave blank)"
                className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg font-mono text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">Title Clearance Status</label>
              <input
                type="text"
                value={rpsStatus}
                onChange={(e) => setRpsStatus(e.target.value)}
                placeholder="e.g. 100% Clear Title • Zero Encumbrances"
                className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-emerald-800 font-semibold"
              />
            </div>
          </div>

          {/* Public Visibility & Privacy Controls Card */}
          <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200/90 space-y-2.5">
            <div className="flex items-center gap-1.5 font-bold text-zinc-950 text-xs">
              <Eye className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Public Visibility &amp; Display Controls</span>
            </div>
            <p className="text-[11px] text-zinc-600 leading-tight">
              Control which sections and sensitive information will be visible to public visitors.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setHideName(!hideName)}
                className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideName
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
              >
                <span className="text-[11px]">Hide Property Name</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                  {hideName ? '🔒 Hidden' : '👁️ Visible'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHidePrice(!hidePrice)}
                className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hidePrice
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
              >
                <span className="text-[11px]">Hide Price (On Request)</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                  {hidePrice ? '🔒 Hidden' : '👁️ Visible'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHideCostSheet(!hideCostSheet)}
                className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideCostSheet
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
              >
                <span className="text-[11px]">Hide Cost Sheet Tab</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                  {hideCostSheet ? '🔒 Tab Hidden' : '👁️ Tab Visible'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHideAmenities(!hideAmenities)}
                className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideAmenities
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
              >
                <span className="text-[11px]">Hide Amenities Tab</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                  {hideAmenities ? '🔒 Tab Hidden' : '👁️ Tab Visible'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHideRera(!hideRera)}
                className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideRera
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
              >
                <span className="text-[11px]">Hide MahaRERA ID</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                  {hideRera ? '🔒 ID Hidden' : '👁️ ID Visible'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHideComplianceTab(!hideComplianceTab)}
                className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideComplianceTab
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
              >
                <span className="text-[11px]">Hide Legal Clearance Tab</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                  {hideComplianceTab ? '🔒 Tab Hidden' : '👁️ Tab Visible'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHideDirectContact(!hideDirectContact)}
                className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition sm:col-span-2 ${hideDirectContact
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
              >
                <span className="text-[11px]">Hide Direct Advisor &amp; WhatsApp Desk</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                  {hideDirectContact ? '🔒 Hidden' : '👁️ Visible'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHideBreadcrumbs(!hideBreadcrumbs)}
                className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition sm:col-span-2 ${hideBreadcrumbs
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
              >
                <span className="text-[11px]">Hide Breadcrumbs Navigation (Home / Properties / ...)</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                  {hideBreadcrumbs ? '🔒 Hidden' : '👁️ Visible'}
                </span>
              </button>
            </div>
          </div>

          {/* Suitable Business Purposes (Multi-Select) */}
          <BusinessPurposesMultiSelect
            selectedIds={selectedPurposes}
            onChange={setSelectedPurposes}
          />

          {/* Multiple Photos Manager */}
          <div className="space-y-2.5 pt-2 border-t border-zinc-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                <span className="font-semibold text-zinc-800">Property Photos ({images.filter(Boolean).length} added)</span>
              </div>
              <button
                type="button"
                onClick={handleAddImageSlot}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Another Photo</span>
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Add multiple photos (Photo #1 is the primary cover image). Only uploaded photos will be displayed on the property page.
            </p>

            {/* Interactive Drag, Drop & Paste Zone */}
            <div
              onPaste={(e) => handleImagePasteOrDrop(e)}
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onDrop={(e) => handleImagePasteOrDrop(e)}
              onClick={() => {
                document.getElementById('hidden-bulk-file-input-add')?.click();
              }}
              className="border-2 border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-100/60 rounded-xl p-3 text-center transition flex flex-col items-center justify-center gap-1 cursor-pointer group"
              title="Click to choose files or press Ctrl+V anywhere to paste screenshot"
            >
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                <Upload className="w-4 h-4 text-amber-700" />
                <span>Upload Photos, Drag &amp; Drop, or Paste Screenshot (Ctrl + V)</span>
              </div>
              <p className="text-[11px] text-zinc-500">
                Supports multiple JPG, PNG, WEBP. Click here to select photos or press Ctrl+V to paste directly.
              </p>
              <input
                id="hidden-bulk-file-input-add"
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  handleMultipleFileUpload(files);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Thumbnail Preview Strip */}
            {images.filter(Boolean).length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto py-1 px-1 bg-zinc-50 rounded-xl border border-zinc-200">
                {images.map((url, idx) => {
                  if (!url) return null;
                  return (
                    <div key={idx} className="relative shrink-0 w-16 h-12 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-100">
                      <img src={url} alt={`Photo #${idx + 1}`} className="w-full h-full object-cover" />
                      {uploadingSlots[idx] && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                          <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                        </div>
                      )}
                      <span className="absolute bottom-0.5 right-0.5 bg-black/80 text-[8px] font-bold text-white px-1 py-0.2 rounded">
                        {idx === 0 ? 'Cover' : `#${idx + 1}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Image Inputs */}
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {images.map((url, index) => (
                <div
                  key={index}
                  onPaste={(e) => handleImagePasteOrDrop(e, index)}
                  onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  onDrop={(e) => handleImagePasteOrDrop(e, index)}
                  className="flex items-center gap-2 p-2 rounded-xl bg-zinc-50 border border-zinc-200"
                >
                  <div className="w-12 h-10 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-200 shrink-0 flex items-center justify-center relative">
                    {uploadingSlots[index] ? (
                      <Loader2 className="w-4 h-4 text-amber-600 animate-spin" />
                    ) : url ? (
                      <img src={url} alt={`#${index + 1}`} className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-zinc-400" />
                    )}
                    <span className="absolute top-0.5 left-0.5 bg-zinc-900/80 text-[8px] font-bold text-white px-1 rounded">
                      #{index + 1}
                    </span>
                  </div>

                  <div className="relative flex-1 flex items-center">
                    <input
                      type="text"
                      value={url}
                      onChange={(e) => handleImageChange(index, e.target.value)}
                      onPaste={(e) => handleImagePasteOrDrop(e, index)}
                      placeholder={index === 0 ? "Cover Photo URL / Paste (Ctrl+V) / Upload" : `Photo #${index + 1} URL / Paste (Ctrl+V) / Upload`}
                      className="w-full pl-3 pr-8 py-1.5 text-xs border border-zinc-200 bg-white rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                    />
                    <label className="absolute right-1 cursor-pointer p-1 text-zinc-400 hover:text-amber-600 rounded" title="Upload Local Photo">
                      <Upload className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileUpload(index, file);
                        }}
                      />
                    </label>
                  </div>

                  {index > 0 && (
                    <button
                      type="button"
                      onClick={() => handleMakeCover(index)}
                      className="p-1.5 text-zinc-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition shrink-0 cursor-pointer"
                      title="Set as Cover Photo"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveImageSlot(index)}
                    className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition shrink-0 cursor-pointer"
                    title="Remove Photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 1 Video Walkthrough */}
          <div className="space-y-1.5 pt-2 border-t border-zinc-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Video className="w-4 h-4 text-amber-600" />
                <span className="font-semibold text-zinc-800">Video Walkthrough (1 Video)</span>
              </div>
              {videoUrl && (
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  Video Attached
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500">
              Paste any YouTube link (watch, share, shorts, live, or embed code), Vimeo, or direct MP4 URL.
            </p>

            <div className="relative flex items-center">
              <input
                type="text"
                value={videoUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  const parsed = parseAndNormalizeVideoUrl(val);
                  if (val.includes('<iframe') && parsed.isValid && parsed.normalizedUrl) {
                    setVideoUrl(parsed.normalizedUrl);
                  } else {
                    setVideoUrl(val);
                  }
                }}
                placeholder="e.g. https://www.youtube.com/watch?v=... or https://youtu.be/... or shorts"
                className="w-full pl-3 pr-8 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400 bg-white"
              />
              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setVideoUrl('')}
                  className="absolute right-2 text-zinc-400 hover:text-rose-600"
                  title="Clear video"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Live Video Preview Box */}
            {videoUrl.trim().length > 0 && (() => {
              const parsed = parseAndNormalizeVideoUrl(videoUrl);
              return (
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2 mt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold flex items-center gap-1.5 text-zinc-800">
                      {parsed.type === 'youtube' && <span className="text-red-600 font-extrabold flex items-center gap-1">▶ YouTube Video</span>}
                      {parsed.type === 'vimeo' && <span className="text-sky-600 font-extrabold flex items-center gap-1">▶ Vimeo Video</span>}
                      {parsed.type === 'direct' && <span className="text-emerald-600 font-extrabold flex items-center gap-1">▶ Direct MP4 Video</span>}
                      {parsed.type === 'unknown' && <span className="text-amber-600 font-extrabold flex items-center gap-1">⚠️ Web Video</span>}
                    </span>
                    {parsed.isValid ? (
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                        ✓ Valid &amp; Playable
                      </span>
                    ) : (
                      <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full">
                        Invalid Link
                      </span>
                    )}
                  </div>

                  {parsed.isValid && parsed.embedUrl && (
                    <div className="relative aspect-video w-full max-w-sm rounded-lg overflow-hidden bg-black border border-zinc-300 shadow-xs">
                      {parsed.type === 'youtube' || parsed.type === 'vimeo' ? (
                        <iframe
                          src={parsed.embedUrl.replace('autoplay=1', 'autoplay=0')}
                          className="w-full h-full border-0"
                          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          title="Video Walkthrough Preview"
                        />
                      ) : (
                        <video
                          src={parsed.embedUrl}
                          controls
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block font-medium text-zinc-700">Description Overview</label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDescription(formatPropertyDescription(description))}
                  className="text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200 px-2 py-0.5 rounded transition cursor-pointer"
                  title="Format all # hashtags to separate lines"
                >
                  🪄 Format #
                </button>
                <button
                  type="button"
                  onClick={handleAiStandardize}
                  disabled={isAiStructuring}
                  className="text-[11px] font-bold text-amber-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-2.5 py-0.5 rounded transition flex items-center gap-1 cursor-pointer shadow-2xs"
                  title="Order and structure description strictly following the 42-point hierarchy using Gemini AI"
                >
                  <Sparkles className="w-3 h-3 text-amber-950" />
                  <span>{isAiStructuring ? 'Structuring with Gemini...' : '✨ Gemini AI Organize (42 Steps)'}</span>
                </button>
              </div>
            </div>
            <textarea
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. #Commercial Shop Available in Nana Peth #Carpet Area: 620 Sq.Ft... Click '✨ Gemini AI Organize' to auto-order into standard 42-point pattern."
              className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400 font-mono text-xs leading-relaxed"
            />
          </div>

          {/* Expandable All Structured Fields Section */}
          <div className="border border-zinc-200 rounded-xl overflow-hidden bg-zinc-50/70">
            <button
              type="button"
              onClick={() => setShowAllExtendedFields((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left bg-white hover:bg-zinc-50 transition cursor-pointer"
            >
              <span className="flex items-center gap-2 font-bold text-zinc-900">
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600" />
                <span>All Specifications, Location, Area, Financial &amp; CRM Fields</span>
              </span>
              <span className="text-[11px] font-bold text-amber-700">
                {showAllExtendedFields ? 'Hide Fields' : '+ Expand All Fields'}
              </span>
            </button>
            {showAllExtendedFields && (
              <div className="p-3 border-t border-zinc-200 bg-white space-y-4">
                <PropertyAllFieldsForm
                  fields={extendedFields}
                  onChange={setExtendedFields}
                  defaultOpenAll={false}
                  dynamicColumns={dynamicSchemaColumns}
                  dynamicValues={dynamicValues}
                  onDynamicChange={setDynamicValues}
                  hiddenFields={hiddenFields}
                  onHiddenFieldsChange={setHiddenFields}
                />
                <PropertyFieldHiderPanel
                  hiddenFields={hiddenFields}
                  onChange={setHiddenFields}
                  dynamicColumns={dynamicSchemaColumns}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="font-medium text-zinc-700">Publish immediately on website</span>
            <button
              type="button"
              onClick={() => setPublishOnWebsite(!publishOnWebsite)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${publishOnWebsite ? 'bg-zinc-900' : 'bg-zinc-300'
                }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${publishOnWebsite ? 'translate-x-4' : 'translate-x-0'
                  }`}
              />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-100 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 rounded-lg transition"
          >
            Cancel
          </button>
          <button
            disabled={isUploadingAny}
            onClick={() => {
              if (!name.trim()) return alert('Please enter property name');
              const cleanImages = images.map((u) => u.trim()).filter(Boolean);
              const finalConfig = (bhk || customConfig).trim() || 'Commercial';
              const extendedDossierPatch = buildExtendedDossierPatch({
                ...extendedFields,
                sqft,
                possession: status
              });
              const finalDesc = embedDossierData(formatPropertyDescription(description.trim()), {
                ...extendedDossierPatch,
                reraNumber: reraNumber.trim(),
                rpsStatus: rpsStatus.trim(),
                availableUnits: availableUnits.trim() || undefined,
                hideName,
                hidePrice,
                hideRera,
                hideComplianceTab,
                hideCostSheet,
                hideAmenities,
                hideDirectContact,
                hideBreadcrumbs,
                hiddenFields,
                suitableFor: selectedPurposes.map(String)
              });

              onAdd({
                ...extendedFields,
                customSchemaFields: dynamicValues,
                hiddenFields,
                title: name,
                name,
                hideName,
                hidePrice,
                hideRera,
                hideComplianceTab,
                hideCostSheet,
                hideAmenities,
                hideDirectContact,
                hideBreadcrumbs,
                reraNumber: reraNumber.trim(),
                rpsStatus: rpsStatus.trim(),
                developer,
                location,
                price,
                bhk: finalConfig,
                configuration: finalConfig,
                propertyType: finalConfig,
                sqft,
                status,
                availableUnits: availableUnits.trim(),
                listingType: listingType === 'Rent' ? 'Rent' : 'Sale',
                businessPurposeIds: selectedPurposes,
                businessPurposes: selectedPurposes,
                description: finalDesc,
                imageUrl: cleanImages[0] || '',
                image: cleanImages[0] || '',
                images: cleanImages,
                videoUrl: (() => {
                  const p = parseAndNormalizeVideoUrl(videoUrl);
                  return p.isValid ? (p.type === 'youtube' || p.type === 'vimeo' ? p.normalizedUrl : p.embedUrl || videoUrl.trim()) : videoUrl.trim();
                })(),
                publishStatus: publishOnWebsite ? 'Published' : 'Draft'
              });
              setExtendedFields({ ...EMPTY_EXTENDED_FIELDS });
              setDynamicValues({});
              setHiddenFields([]);
              onClose();
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-black hover:bg-zinc-800 rounded-lg transition shadow-xs cursor-pointer disabled:opacity-50"
          >
            {isUploadingAny ? 'Uploading Photos...' : (publishOnWebsite ? 'Publish Property' : 'Save as Draft')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ================= EDIT PROPERTY MODAL =================
export function EditPropertyModal({
  isOpen,
  onClose,
  onSave,
  property,
  availableLocations = [],
  availablePropertyTypes = []
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string | number, data: any) => Promise<void> | void;
  property: any;
  availableLocations?: { name: string }[];
  availablePropertyTypes?: { name: string }[];
}) {
  const [name, setName] = useState('');
  const [developer, setDeveloper] = useState('');
  const [location, setLocation] = useState('');
  const [price, setPrice] = useState('');
  const [bhk, setBhk] = useState('');
  const [customConfig, setCustomConfig] = useState('');
  const [isCustomConfig, setIsCustomConfig] = useState(false);
  const [sqft, setSqft] = useState('');
  const [status, setStatus] = useState('Ready to Move');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>(['']);
  const [videoUrl, setVideoUrl] = useState('');
  const [listingType, setListingType] = useState<'Buy' | 'Rent'>('Buy');
  const [selectedPurposes, setSelectedPurposes] = useState<(number | string)[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Screenshot Dossier & Full Specifications States
  const [activeTab, setActiveTab] = useState<'overview' | 'all_fields' | 'hider' | 'dossier' | 'financials' | 'amenities' | 'compliance' | 'media'>('overview');
  const [extendedFields, setExtendedFields] = useState<ExtendedPropertyFields>({ ...EMPTY_EXTENDED_FIELDS });
  const dynamicSchemaColumns = useDynamicPropertySchema(isOpen);
  const [dynamicValues, setDynamicValues] = useState<Record<string, string>>({});
  const [hiddenFields, setHiddenFields] = useState<string[]>([]);
  const [liveProperty, setLiveProperty] = useState<any>(null);
  const dirtyExtendedRef = React.useRef(false);
  const [publishStatus, setPublishStatus] = useState<'Published' | 'Draft'>('Published');
  const [highlights, setHighlights] = useState<string[]>([]);
  const [newHighlight, setNewHighlight] = useState('');
  const [connectivity, setConnectivity] = useState<string[]>([]);
  const [newConnectivity, setNewConnectivity] = useState('');
  const [amenitiesList, setAmenitiesList] = useState<string[]>([]);
  const [newAmenity, setNewAmenity] = useState('');
  const [reraNumber, setReraNumber] = useState('');
  const [rpsStatus, setRpsStatus] = useState('100% Clear Title • Zero Encumbrances');
  const [legalVettingText, setLegalVettingText] = useState('This property has completed 100% title deed investigation, environmental clearance, and commencement certification as registered under Government of Maharashtra MahaRERA.');
  const [possession, setPossession] = useState('Ready to Move');
  const [availableUnits, setAvailableUnits] = useState('');

  // Privacy & Granular Hide/Unhide Toggles
  const [hideName, setHideName] = useState(false);
  const [hidePrice, setHidePrice] = useState(false);
  const [hideRera, setHideRera] = useState(false);
  const [hideComplianceTab, setHideComplianceTab] = useState(false);
  const [hideCostSheet, setHideCostSheet] = useState(false);
  const [hideAmenities, setHideAmenities] = useState(false);
  const [hideDirectContact, setHideDirectContact] = useState(true);
  const [hideBreadcrumbs, setHideBreadcrumbs] = useState(true);
  const [hideHighlights, setHideHighlights] = useState(false);
  const [hideConnectivity, setHideConnectivity] = useState(false);

  // Financial Cost Sheet Manual Override States
  const [costSheetMode, setCostSheetMode] = useState<'auto' | 'custom'>('auto');
  const [customCostSheet, setCustomCostSheet] = useState<{
    baseAgreementValue?: string;
    stampDuty?: string;
    registrationCharges?: string;
    gst?: string;
    brokerage?: string;
    totalLandedOutlay?: string;
  }>({});
  const [isAiStructuring, setIsAiStructuring] = useState(false);
  const [uploadingSlots, setUploadingSlots] = useState<{ [key: number]: boolean }>({});

  const handleAiStandardize = async () => {
    if (!description.trim()) {
      alert('Please enter or paste property description text first.');
      return;
    }
    setIsAiStructuring(true);
    try {
      const res = await fetch('/api/properties/standardize-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawDescription: description,
          context: {
            title: name,
            location,
            price,
            sqft,
            bhk,
            status,
            developer,
            suitableFor: selectedPurposes
          }
        })
      });
      const data = await res.json();
      if (data?.success && data.standardizedDescription) {
        setDescription(data.standardizedDescription);
      } else {
        setDescription(formatPropertyDescription(description));
      }
    } catch {
      setDescription(formatPropertyDescription(description));
    } finally {
      setIsAiStructuring(false);
    }
  };

  // Update states when property changes
  React.useEffect(() => {
    if (property) {
      setName(property.name || property.title || '');
      setDeveloper(property.developer || '');
      setLocation(property.location || property.address || '');
      setPrice(property.priceFormatted || (property.price ? formatIndianPrice(property.price) : ''));

      const bStr = String(property.configuration || property.bhk || property.pt_name || '').trim();
      const isKnown = CATEGORY_OPTIONS.some((c) => c.toLowerCase() === bStr.toLowerCase()) ||
        ['1 BHK', '2 BHK', '3 BHK', '4 BHK', '4.5+ BHK Penthouse', 'Sky Villa'].some((t) => t.toLowerCase() === bStr.toLowerCase());

      if (bStr && !isKnown) {
        setIsCustomConfig(true);
        setCustomConfig(bStr);
        setBhk(bStr);
      } else {
        setIsCustomConfig(false);
        setCustomConfig('');
        setBhk(bStr || 'Office Space');
      }

      const sStr = String(property.sqft || property.carpetArea || '');
      setSqft(sStr.toLowerCase().includes('sq') ? sStr : (sStr ? `${sStr} Sq.Ft.` : ''));

      setStatus(property.status || property.publishStatus || 'Possession on Request');
      setPublishStatus(
        String(property.publishStatus || property.status || '').toLowerCase() === 'draft'
          ? 'Draft'
          : 'Published'
      );
      setExtendedFields(extractExtendedFields(property));

      // Parse dossier metadata
      const { cleanDescription, dossier } = parseDossierData(property.description || '');
      setDescription(formatPropertyDescription(cleanDescription || property.description || ''));
      setHideName(Boolean(property.hideName ?? dossier.hideName));
      setHidePrice(Boolean(property.hidePrice ?? dossier.hidePrice));
      setHideRera(Boolean(property.hideRera ?? dossier.hideRera));
      setHideComplianceTab(Boolean(property.hideComplianceTab ?? dossier.hideComplianceTab));
      setHideCostSheet(Boolean(property.hideCostSheet ?? dossier.hideCostSheet));
      setHideAmenities(Boolean(property.hideAmenities ?? dossier.hideAmenities));
      setHideHighlights(Boolean(property.hideHighlights ?? dossier.hideHighlights));
      setHideConnectivity(Boolean(property.hideConnectivity ?? dossier.hideConnectivity));
      setHideDirectContact(property.hideDirectContact === false || dossier.hideDirectContact === false ? false : true);
      setHideBreadcrumbs(property.hideBreadcrumbs === undefined ? (dossier.hideBreadcrumbs === undefined ? true : Boolean(dossier.hideBreadcrumbs)) : Boolean(property.hideBreadcrumbs));
      setHiddenFields(normalizeHiddenFieldsList(property.hiddenFields ?? dossier.hiddenFields));

      // Highlights
      let initHl: string[] = [];
      if (Array.isArray(property.highlights) && property.highlights.length > 0) {
        initHl = property.highlights;
      } else if (Array.isArray(dossier.highlights) && dossier.highlights.length > 0) {
        initHl = dossier.highlights;
      } else if (Array.isArray(property.specs) && property.specs.length > 0) {
        initHl = property.specs
          .filter((s: any) => !s.key.toLowerCase().includes('rera') && !s.key.toLowerCase().includes('road') && !s.key.toLowerCase().includes('area'))
          .map((s: any) => `${s.key}: ${s.value}`);
      }
      if (initHl.length === 0) {
        const isComm = (property.bhk || '').toLowerCase().includes('office') || (property.bhk || '').toLowerCase().includes('shop') || (property.bhk || '').toLowerCase().includes('commercial');
        initHl = getDefaultHighlights(isComm, property.bhk || '');
      }
      setHighlights(initHl);

      // Connectivity
      let initConn: string[] = [];
      if (Array.isArray(property.connectivity) && property.connectivity.length > 0) {
        initConn = property.connectivity;
      } else if (Array.isArray(dossier.connectivity) && dossier.connectivity.length > 0) {
        initConn = dossier.connectivity;
      } else if (Array.isArray(property.specs) && property.specs.length > 0) {
        const road = property.specs.find((s: any) => s.key.toLowerCase().includes('road') || s.key.toLowerCase().includes('connectivity'));
        if (road) initConn.push(`Road Connectivity: ${road.value}`);
      }
      if (initConn.length === 0) {
        initConn = getDefaultConnectivity(property.location || '', property.locality || '');
      }
      setConnectivity(initConn);

      // Amenities List
      let initAm: string[] = [];
      if (Array.isArray(property.amenitiesList) && property.amenitiesList.length > 0) {
        initAm = property.amenitiesList.map((a: any) => typeof a === 'string' ? a : a.title || '');
      } else if (Array.isArray(dossier.amenitiesList) && dossier.amenitiesList.length > 0) {
        initAm = dossier.amenitiesList.map((a: any) => typeof a === 'string' ? a : a.title || '');
      } else {
        initAm = PRESET_AMENITIES.slice(0, 8);
      }
      setAmenitiesList(initAm.filter(Boolean));

      // RERA: Never default to mock PRM/PUN/RERA/2026/0491
      const rawRera = property.reraNumber || dossier.reraNumber || (property.specs?.find((s: any) => s.key.toLowerCase().includes('rera'))?.value) || '';
      setReraNumber((rawRera === 'PRM/PUN/RERA/2026/0491' || rawRera === 'PRM/PUN/COM/2026/0882') ? '' : rawRera);

      // Title & Possession & Legal Vetting
      setRpsStatus(property.rpsStatus || dossier.rpsStatus || '100% Clear Title • Zero Encumbrances');
      setLegalVettingText(property.legalVettingText || dossier.legalVettingText || 'This property has completed 100% title deed investigation, environmental clearance, and commencement certification as registered under Government of Maharashtra MahaRERA.');
      setPossession(property.possession || dossier.PossessionName || dossier.possession || (property.status && property.status !== 'Ready to Move' ? property.status : 'Possession on Request'));
      setAvailableUnits(String(property.availableUnits || dossier.availableUnits || dossier.AvailableUnits || ''));

      // Custom Cost Sheet Override
      const sheet = property.customCostSheet || dossier.customCostSheet || {};
      setCustomCostSheet(sheet);
      if (sheet.baseAgreementValue || sheet.stampDuty || sheet.totalLandedOutlay) {
        setCostSheetMode('custom');
      } else {
        setCostSheetMode('auto');
      }

      // Extract existing images
      let propImages: string[] = [];
      if (Array.isArray(property.images) && property.images.length > 0) {
        propImages = property.images
          .map((img: any) => (typeof img === 'string' ? img : img?.url || ''))
          .filter(Boolean);
      }
      if (propImages.length === 0 && Array.isArray(property.all_images) && property.all_images.length > 0) {
        propImages = property.all_images.filter(Boolean);
      }
      if (propImages.length === 0) {
        const single = property.image || property.imageUrl;
        if (single) propImages = [single];
      }
      setImages(propImages.length > 0 ? propImages : ['']);

      // Extract existing videoUrl
      setVideoUrl(property.videoUrl || property.video || '');

      // Extract existing listingType (Buy vs Rent)
      const rawLt = String(property.listingType || property.listing_type || property.type || '').toLowerCase();
      if (rawLt.includes('rent') || rawLt.includes('lease')) {
        setListingType('Rent');
      } else {
        setListingType('Buy');
      }

      // Extract existing business purposes
      const existingPIds: (number | string)[] = Array.isArray(property.businessPurposeIds)
        ? [...property.businessPurposeIds]
        : (Array.isArray(property.businessPurposes) ? property.businessPurposes.map((bp: any) => bp.name || bp.id || bp) : []);

      if (Array.isArray(dossier?.suitableFor)) {
        for (const sf of dossier.suitableFor) {
          if (sf && !existingPIds.includes(sf)) {
            existingPIds.push(sf);
          }
        }
      } else if (typeof dossier?.suitableFor === 'string' && dossier.suitableFor.trim()) {
        const parts = dossier.suitableFor.split(/[,|]/).map((s: string) => s.trim()).filter(Boolean);
        for (const p of parts) {
          if (!existingPIds.includes(p)) existingPIds.push(p);
        }
      }
      setSelectedPurposes(existingPIds);
      setUploadingSlots({});
      dirtyExtendedRef.current = false;
      setLiveProperty(property);
    }
  }, [property]);

  // Silently fetch fresh full DB row (p.*, loc_city, loc_state, proj_name, dossierData) on open
  React.useEffect(() => {
    if (!isOpen || !property?.id) return;
    let active = true;
    fetch(`/api/admin/properties/${property.id}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.success || !data.property) return;
        setLiveProperty(data.property);
        if (!dirtyExtendedRef.current) {
          setExtendedFields(extractExtendedFields(data.property));
          setDynamicValues(extractDynamicColumnValues(data.property, dynamicSchemaColumns));
          setHiddenFields(normalizeHiddenFieldsList(data.property.hiddenFields ?? data.property.dossier?.hiddenFields));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, property?.id]);

  React.useEffect(() => {
    const sourceProp = liveProperty || property;
    if (sourceProp && !dirtyExtendedRef.current) {
      setDynamicValues(extractDynamicColumnValues(sourceProp, dynamicSchemaColumns));
    }
  }, [property, liveProperty, dynamicSchemaColumns]);

  if (!isOpen || !property) return null;

  const isUploadingAny = Object.keys(uploadingSlots).length > 0;

  const handleAddImageSlot = () => setImages((prev) => [...prev, '']);
  const handleRemoveImageSlot = (index: number) => {
    setImages((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [''];
    });
  };
  const handleImageChange = (index: number, val: string) => {
    setImages((prev) => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };
  const handleMakeCover = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const item = prev[index];
      const rest = prev.filter((_, i) => i !== index);
      return [item, ...rest];
    });
  };
  const handleFileUpload = async (index: number, file: File) => {
    setUploadingSlots((prev) => ({ ...prev, [index]: true }));
    try {
      const uploadedUrl = await uploadPropertyPhoto(file, property?.id || 'edit', (previewUrl) => {
        handleImageChange(index, previewUrl);
      });
      if (uploadedUrl) {
        handleImageChange(index, uploadedUrl);
      }
    } finally {
      setUploadingSlots((prev) => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
    }
  };

  const handleMultipleFileUpload = (files: File[]) => {
    if (files.length === 0) return;
    const targetIndices: number[] = [];
    const nextImages = [...images];
    for (const file of files) {
      const emptyIdx = nextImages.findIndex((img) => !img);
      if (emptyIdx >= 0) {
        nextImages[emptyIdx] = '__pending__';
        targetIndices.push(emptyIdx);
      } else {
        targetIndices.push(nextImages.length);
        nextImages.push('__pending__');
      }
    }
    setImages(nextImages.map((v) => (v === '__pending__' ? '' : v)));
    files.forEach((file, idx) => {
      handleFileUpload(targetIndices[idx], file);
    });
  };

  const handleImagePasteOrDrop = (e: React.ClipboardEvent | React.DragEvent, targetIndex?: number) => {
    const file = extractImageFromPasteOrDrop(e);
    if (file) {
      e.preventDefault();
      e.stopPropagation();
      if (targetIndex !== undefined) {
        handleFileUpload(targetIndex, file);
      } else {
        handleMultipleFileUpload([file]);
      }
      return true;
    }
    return false;
  };

  const handleAddHighlight = () => {
    if (newHighlight.trim()) {
      setHighlights((prev) => [...prev, newHighlight.trim()]);
      setNewHighlight('');
    }
  };

  const handleRemoveHighlight = (idx: number) => {
    setHighlights((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateHighlight = (idx: number, val: string) => {
    setHighlights((prev) => {
      const next = [...prev];
      next[idx] = val;
      return next;
    });
  };

  const handleAddConnectivity = () => {
    if (newConnectivity.trim()) {
      setConnectivity((prev) => [...prev, newConnectivity.trim()]);
      setNewConnectivity('');
    }
  };

  const handleRemoveConnectivity = (idx: number) => {
    setConnectivity((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateConnectivity = (idx: number, val: string) => {
    setConnectivity((prev) => {
      const next = [...prev];
      next[idx] = val;
      return next;
    });
  };

  const handleAddAmenity = (name: string) => {
    const clean = name.trim();
    if (clean && !amenitiesList.includes(clean)) {
      setAmenitiesList((prev) => [...prev, clean]);
      setNewAmenity('');
    }
  };

  const handleRemoveAmenity = (name: string) => {
    setAmenitiesList((prev) => prev.filter((a) => a !== name));
  };

  const handleResetHighlights = () => {
    const isComm = (bhk || '').toLowerCase().includes('office') || (bhk || '').toLowerCase().includes('shop') || (bhk || '').toLowerCase().includes('commercial');
    setHighlights(getDefaultHighlights(isComm, bhk));
  };

  const handleResetConnectivity = () => {
    setConnectivity(getDefaultConnectivity(location, ''));
  };

  const handleSave = async () => {
    if (!name.trim()) return alert('Please enter property name');
    setIsSaving(true);
    try {
      const cleanImages = images.map((u) => u.trim()).filter(Boolean);
      const pVid = parseAndNormalizeVideoUrl(videoUrl);
      const cleanVideo = pVid.isValid ? (pVid.type === 'youtube' || pVid.type === 'vimeo' ? pVid.normalizedUrl : pVid.embedUrl || videoUrl.trim()) : videoUrl.trim();
      const finalConfig = (bhk || customConfig).trim() || 'Commercial';

      const sourceProp = liveProperty || property;
      const { dossier: existingDossier } = parseDossierData(sourceProp?.description || '');
      const parsedEditedPrice = parseIndianPriceToNumber(price);
      const syncedExpectedPrice =
        parsedEditedPrice !== null
          ? (parsedEditedPrice > 0 ? formatIndianPrice(parsedEditedPrice) : '0')
          : existingDossier.ExpectedPrice;
      const extendedDossierPatch = buildExtendedDossierPatch({
        ...extendedFields,
        sqft,
        possession
      });
      const updatedDossierFields: Record<string, any> = {
        ...(sourceProp?.dossierData && typeof sourceProp.dossierData === 'object' ? sourceProp.dossierData : {}),
        ...(sourceProp?.dossier && typeof sourceProp.dossier === 'object' ? sourceProp.dossier : {}),
        ...existingDossier,
        ...extendedDossierPatch,
        ...(syncedExpectedPrice !== undefined ? { ExpectedPrice: syncedExpectedPrice } : {}),
        ...(listingType === 'Rent' && syncedExpectedPrice !== undefined ? { RentPM: syncedExpectedPrice } : {}),
        ...(existingDossier.Price !== undefined && syncedExpectedPrice !== undefined ? { Price: syncedExpectedPrice } : {}),
        highlights: highlights.filter(Boolean),
        connectivity: connectivity.filter(Boolean),
        amenitiesList: amenitiesList.filter(Boolean),
        reraNumber: reraNumber.trim(),
        possession: possession.trim(),
        PossessionName: possession.trim(),
        availableUnits: availableUnits.trim(),
        rpsStatus: rpsStatus.trim(),
        legalVettingText: legalVettingText.trim(),
        suitableFor: selectedPurposes.map(String),
        hideName: Boolean(hideName),
        hidePrice: Boolean(hidePrice),
        hideRera: Boolean(hideRera),
        hideComplianceTab: Boolean(hideComplianceTab),
        hideCostSheet: Boolean(hideCostSheet),
        hideAmenities: Boolean(hideAmenities),
        hideHighlights: Boolean(hideHighlights),
        hideConnectivity: Boolean(hideConnectivity),
        hideDirectContact: Boolean(hideDirectContact),
        hideBreadcrumbs: Boolean(hideBreadcrumbs),
        hiddenFields,
        customCostSheet: costSheetMode === 'custom' ? customCostSheet : undefined
      };
      const finalDescription = embedDossierData(formatPropertyDescription(description.trim()), updatedDossierFields);

      await onSave(property.id, {
        ...extendedFields,
        customSchemaFields: dynamicValues,
        hiddenFields,
        name: name.trim(),
        title: name.trim(),
        hideName: Boolean(hideName),
        hidePrice: Boolean(hidePrice),
        hideRera: Boolean(hideRera),
        hideComplianceTab: Boolean(hideComplianceTab),
        hideCostSheet: Boolean(hideCostSheet),
        hideAmenities: Boolean(hideAmenities),
        hideHighlights: Boolean(hideHighlights),
        hideConnectivity: Boolean(hideConnectivity),
        hideDirectContact: Boolean(hideDirectContact),
        hideBreadcrumbs: Boolean(hideBreadcrumbs),
        customCostSheet: costSheetMode === 'custom' ? customCostSheet : undefined,
        developer: developer.trim(),
        location: location.trim(),
        address: location.trim(),
        price,
        bhk: finalConfig,
        configuration: finalConfig,
        propertyType: finalConfig,
        sqft,
        listingType: listingType === 'Rent' ? 'Rent' : 'Sale',
        status: possession || status,
        possession: possession.trim(),
        availableUnits: availableUnits.trim(),
        publishStatus: publishStatus === 'Draft' || status === 'Draft' ? 'Draft' : 'Published',
        businessPurposeIds: selectedPurposes,
        businessPurposes: selectedPurposes,
        description: finalDescription,
        highlights: highlights.filter(Boolean),
        connectivity: connectivity.filter(Boolean),
        amenitiesList: amenitiesList.filter(Boolean),
        reraNumber: reraNumber.trim(),
        rpsStatus: rpsStatus.trim(),
        legalVettingText: legalVettingText.trim(),
        imageUrl: cleanImages[0] || '',
        image: cleanImages[0] || '',
        images: cleanImages,
        videoUrl: cleanVideo
      });
      onClose();
    } catch (err: any) {
      alert(err.message || 'Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-3.5 sm:p-6 border border-zinc-200 shadow-2xl space-y-3 sm:space-y-4 max-h-[96vh] sm:max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold shadow-2xs">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-zinc-950 text-base">Edit Property Listing &amp; Dossier</h3>
              <p className="text-[11px] text-zinc-500">Edit core specifications, architectural highlights, connectivity, and amenities</p>
            </div>
          </div>
          <button onClick={onClose} disabled={isSaving} className="p-1.5 text-zinc-400 hover:text-zinc-700 rounded-lg cursor-pointer transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1.5 p-1 bg-zinc-100 rounded-xl border border-zinc-200 shrink-0 text-xs font-bold overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`py-1.5 px-3 rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${activeTab === 'overview'
                ? 'bg-white text-zinc-950 shadow-xs font-black'
                : 'text-zinc-600 hover:text-zinc-900'
              }`}
          >
            <Building2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Overview &amp; Display</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('all_fields')}
            className={`py-1.5 px-3 rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${activeTab === 'all_fields'
                ? 'bg-white text-zinc-950 shadow-xs font-black'
                : 'text-zinc-600 hover:text-zinc-900'
              }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>All Specs &amp; Fields</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hider')}
            className={`py-1.5 px-3 rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${activeTab === 'hider'
                ? 'bg-white text-zinc-950 shadow-xs font-black'
                : 'text-zinc-600 hover:text-zinc-900'
              }`}
          >
            <EyeOff className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span>Field Hider {hiddenFields.length > 0 ? `(${hiddenFields.length})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dossier')}
            className={`py-1.5 px-3 rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${activeTab === 'dossier'
                ? 'bg-white text-zinc-950 shadow-xs font-black'
                : 'text-zinc-600 hover:text-zinc-900'
              }`}
          >
            <Compass className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Executive Dossier</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('financials')}
            className={`py-1.5 px-3 rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${activeTab === 'financials'
                ? 'bg-white text-zinc-950 shadow-xs font-black'
                : 'text-zinc-600 hover:text-zinc-900'
              }`}
          >
            <Calculator className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Cost Sheet {hideCostSheet ? '(Hidden)' : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('amenities')}
            className={`py-1.5 px-3 rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${activeTab === 'amenities'
                ? 'bg-white text-zinc-950 shadow-xs font-black'
                : 'text-zinc-600 hover:text-zinc-900'
              }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Amenities {hideAmenities ? '(Hidden)' : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('compliance')}
            className={`py-1.5 px-3 rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${activeTab === 'compliance'
                ? 'bg-white text-zinc-950 shadow-xs font-black'
                : 'text-zinc-600 hover:text-zinc-900'
              }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>RERA &amp; Legal {hideComplianceTab ? '(Hidden)' : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('media')}
            className={`py-1.5 px-3 rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${activeTab === 'media'
                ? 'bg-white text-zinc-950 shadow-xs font-black'
                : 'text-zinc-600 hover:text-zinc-900'
              }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Media ({images.filter(Boolean).length})</span>
          </button>
        </div>

        {/* Tab 1: Overview & Typology */}
        {activeTab === 'overview' && (
          <div className="space-y-3.5 text-xs overflow-y-auto pr-1 flex-1 animate-in fade-in">
            {/* Listing Purpose Tab: Buy vs Rent */}
            <div>
              <label className="block font-semibold text-zinc-800 mb-1.5">Listing Purpose / Intent *</label>
              <div className="flex items-center gap-2 p-1.5 bg-zinc-100 rounded-xl border border-zinc-200">
                <button
                  type="button"
                  onClick={() => setListingType('Buy')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${listingType === 'Buy'
                      ? 'bg-amber-500 text-zinc-950 shadow-sm font-black'
                      : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                    }`}
                >
                  <span>🏠 For Buy / Sale</span>
                </button>
                <button
                  type="button"
                  onClick={() => setListingType('Rent')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${listingType === 'Rent'
                      ? 'bg-amber-500 text-zinc-950 shadow-sm font-black'
                      : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                    }`}
                >
                  <span>🔑 For Rent / Lease</span>
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-zinc-800">Property Name / Title *</label>
                <button
                  type="button"
                  onClick={() => setHideName(!hideName)}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold transition border cursor-pointer ${hideName
                      ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                      : 'bg-zinc-100 text-zinc-600 border-zinc-200 hover:bg-zinc-200'
                    }`}
                  title="Toggle hiding property name from public visitors"
                >
                  {hideName ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5 text-zinc-500" />}
                  <span>{hideName ? 'Name Hidden (Confidential)' : 'Hide Name'}</span>
                </button>
              </div>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                placeholder="e.g. Signature Sky Suites"
              />
              {hideName && (
                <p className="mt-1 text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                  🔒 Public customers will see <strong>"Confidential Property"</strong> instead of the actual name.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">Developer / Brand</label>
                <input
                  type="text"
                  value={developer}
                  onChange={(e) => setDeveloper(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                  placeholder="e.g. ANV Reealty"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">Location / Locality</label>
                <input
                  type="text"
                  list="admin-available-locations-edit"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                  placeholder="e.g. Baner, Pune"
                />
                <datalist id="admin-available-locations-edit">
                  {availableLocations.map((l, i) => (
                    <option key={i} value={l.name} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-zinc-800">
                    {listingType === 'Rent' ? 'Rent (₹ / Month) *' : 'Sale Price (₹) *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setHidePrice(!hidePrice)}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold transition border cursor-pointer ${hidePrice
                        ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                        : 'bg-zinc-100 text-zinc-600 border-zinc-200 hover:bg-zinc-200'
                      }`}
                    title="Toggle hiding price from public visitors"
                  >
                    {hidePrice ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5 text-zinc-500" />}
                    <span>{hidePrice ? 'Price Hidden' : 'Hide Price'}</span>
                  </button>
                </div>
                <PriceInputWithSuggestions
                  value={price}
                  onChange={setPrice}
                  listingType={listingType}
                  placeholder={listingType === 'Rent' ? 'e.g. ₹45,000 / month' : 'e.g. ₹1.85 Cr'}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                />
                {hidePrice && (
                  <p className="mt-1 text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                    🔒 Customers will see <strong>"Price on Request"</strong> on website.
                  </p>
                )}
              </div>
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">
                  Category / Configuration *
                </label>
                <CategoryTagSelector
                  value={bhk}
                  placeholder="-- Choose Category / Configuration --"
                  onChange={(val) => {
                    setBhk(val);
                    setCustomConfig(val);
                    setIsCustomConfig(false);
                  }}
                  onTagSelected={(tag) => {
                    if (tag === 'PreLaunch') {
                      setStatus('Pre-Launch');
                      setPossession('Pre-Launch');
                    } else if (tag === 'Preleased') {
                      setStatus('Ready to Move');
                      setPossession('Ready to Move');
                    } else if (tag === 'New') {
                      setStatus('Ready to Move');
                      setPossession('Ready to Move');
                    }
                  }}
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">Carpet Area</label>
                <input
                  type="text"
                  value={sqft}
                  onChange={(e) => setSqft(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                  placeholder="e.g. 1,450 Sq.Ft."
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">Possession / Stage</label>
                <input
                  type="text"
                  value={possession}
                  onChange={(e) => {
                    setPossession(e.target.value);
                    setStatus(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                  placeholder="e.g. Ready to Move or Dec 2026"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">Available Units</label>
                <input
                  type="text"
                  value={availableUnits}
                  onChange={(e) => setAvailableUnits(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                  placeholder="e.g. 5 Units / 3 Offices"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">Verification Badge</label>
                <input
                  type="text"
                  value={rpsStatus}
                  onChange={(e) => setRpsStatus(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                  placeholder="e.g. Verified Listing ✓ or 100% Clear Title"
                />
              </div>
            </div>

            {/* Suitable For (Permitted Operations & Businesses) */}
            <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200">
              <BusinessPurposesMultiSelect
                selectedIds={selectedPurposes}
                onChange={setSelectedPurposes}
              />
            </div>

            {/* Public Visibility & Privacy Controls Card */}
            <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200/90 space-y-2.5">
              <div className="flex items-center gap-1.5 font-bold text-zinc-950 text-xs">
                <Eye className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Public Visibility &amp; Display Controls</span>
              </div>
              <p className="text-[11px] text-zinc-600 leading-tight">
                Control which tabs and sensitive pricing/registration sections are visible to visitors on the website.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                {/* Toggle 1: Hide Name */}
                <button
                  type="button"
                  onClick={() => setHideName(!hideName)}
                  className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideName
                      ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                    }`}
                >
                  <span className="text-[11px]">Hide Property Name</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                    {hideName ? '🔒 Hidden' : '👁️ Visible'}
                  </span>
                </button>

                {/* Toggle 2: Hide Price */}
                <button
                  type="button"
                  onClick={() => setHidePrice(!hidePrice)}
                  className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hidePrice
                      ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                    }`}
                >
                  <span className="text-[11px]">Hide Price (On Request)</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                    {hidePrice ? '🔒 Hidden' : '👁️ Visible'}
                  </span>
                </button>

                {/* Toggle 3: Hide Cost Sheet Tab */}
                <button
                  type="button"
                  onClick={() => setHideCostSheet(!hideCostSheet)}
                  className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideCostSheet
                      ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                    }`}
                >
                  <span className="text-[11px]">Hide Cost Sheet Tab</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                    {hideCostSheet ? '🔒 Tab Hidden' : '👁️ Tab Visible'}
                  </span>
                </button>

                {/* Toggle 4: Hide Amenities Tab */}
                <button
                  type="button"
                  onClick={() => setHideAmenities(!hideAmenities)}
                  className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideAmenities
                      ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                    }`}
                >
                  <span className="text-[11px]">Hide Amenities Tab</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                    {hideAmenities ? '🔒 Tab Hidden' : '👁️ Tab Visible'}
                  </span>
                </button>

                {/* Toggle 5: Hide Compliance Tab */}
                <button
                  type="button"
                  onClick={() => setHideComplianceTab(!hideComplianceTab)}
                  className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideComplianceTab
                      ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                    }`}
                >
                  <span className="text-[11px]">Hide MahaRERA &amp; Legal Clearance Tab</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                    {hideComplianceTab ? '🔒 Tab Hidden' : '👁️ Tab Visible'}
                  </span>
                </button>

                {/* Toggle 6: Hide Direct Advisor & WhatsApp Desk */}
                <button
                  type="button"
                  onClick={() => setHideDirectContact(!hideDirectContact)}
                  className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideDirectContact
                      ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                    }`}
                >
                  <span className="text-[11px]">Hide Direct Advisor &amp; WhatsApp Desk</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                    {hideDirectContact ? '🔒 Hidden' : '👁️ Visible'}
                  </span>
                </button>

                {/* Toggle 7: Hide Breadcrumbs Navigation */}
                <button
                  type="button"
                  onClick={() => setHideBreadcrumbs(!hideBreadcrumbs)}
                  className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${hideBreadcrumbs
                      ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                    }`}
                >
                  <span className="text-[11px]">Hide Breadcrumbs Navigation (Home / Properties / ...)</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-zinc-200">
                    {hideBreadcrumbs ? '🔒 Hidden' : '👁️ Visible'}
                  </span>
                </button>

                {/* Toggle 8: Website Publish Status */}
                <button
                  type="button"
                  onClick={() => setPublishStatus(publishStatus === 'Published' ? 'Draft' : 'Published')}
                  className={`flex items-center justify-between p-2 rounded-lg border text-left cursor-pointer transition ${publishStatus === 'Published'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold'
                      : 'bg-zinc-100 border-zinc-300 text-zinc-700 hover:bg-zinc-200/70'
                    }`}
                >
                  <span className="text-[11px]">Website Publish Status</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/90 border border-zinc-200">
                    {publishStatus === 'Published' ? 'Published' : 'Draft'}
                  </span>
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-semibold text-zinc-800 text-xs">
                  Architectural Narrative &amp; Orientation (Description)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDescription(formatPropertyDescription(description))}
                    className="text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200 px-2 py-0.5 rounded transition cursor-pointer"
                    title="Split all # hashtags onto new lines"
                  >
                    🪄 Format #
                  </button>
                  <button
                    type="button"
                    onClick={handleAiStandardize}
                    disabled={isAiStructuring}
                    className="text-[11px] font-bold text-amber-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-2.5 py-0.5 rounded transition flex items-center gap-1 cursor-pointer shadow-2xs"
                    title="Organize into standard 42-point hierarchy using Gemini AI"
                  >
                    <Sparkles className="w-3 h-3 text-amber-950" />
                    <span>{isAiStructuring ? 'Structuring with Gemini...' : '✨ Gemini AI Organize (42 Steps)'}</span>
                  </button>
                </div>
              </div>
              <textarea
                rows={7}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition font-mono text-xs leading-relaxed"
                placeholder="Overview of layout, architecture, amenities, and connectivity..."
              />
            </div>
          </div>
        )}

        {/* Tab 2: All Specifications, Location, Area, Financial & CRM Fields */}
        {activeTab === 'all_fields' && (
          <div className="space-y-3 text-xs overflow-y-auto pr-1 flex-1 animate-in fade-in">
            <PropertyAllFieldsForm
              fields={extendedFields}
              onChange={(next) => {
                dirtyExtendedRef.current = true;
                setExtendedFields(next);
              }}
              defaultOpenAll={true}
              dynamicColumns={dynamicSchemaColumns}
              dynamicValues={dynamicValues}
              onDynamicChange={(next) => {
                dirtyExtendedRef.current = true;
                setDynamicValues(next);
              }}
              hiddenFields={hiddenFields}
              onHiddenFieldsChange={(next) => {
                dirtyExtendedRef.current = true;
                setHiddenFields(next);
              }}
            />
          </div>
        )}

        {/* Tab 2B: Per-Field Detail Page Hider */}
        {activeTab === 'hider' && (
          <div className="space-y-3 text-xs overflow-y-auto pr-1 flex-1 animate-in fade-in">
            <PropertyFieldHiderPanel
              hiddenFields={hiddenFields}
              onChange={(next) => {
                dirtyExtendedRef.current = true;
                setHiddenFields(next);
              }}
              dynamicColumns={dynamicSchemaColumns}
            />
          </div>
        )}

        {/* Tab 3: Executive Dossier */}
        {activeTab === 'dossier' && (
          <div className="space-y-4 text-xs overflow-y-auto pr-1 flex-1 animate-in fade-in">
            {/* Engineering & Architectural Highlights */}
            <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-zinc-950 text-xs flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-600" />
                    <span>Engineering &amp; Architectural Highlights</span>
                  </h4>
                  <p className="text-[11px] text-zinc-500">Displays in the executive dossier on the property page</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHideHighlights(!hideHighlights)}
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 cursor-pointer transition ${hideHighlights
                        ? 'bg-amber-100 text-amber-950 border-amber-400 font-black'
                        : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                      }`}
                  >
                    {hideHighlights ? <EyeOff className="w-3 h-3 text-amber-700" /> : <Eye className="w-3 h-3 text-zinc-500" />}
                    <span>{hideHighlights ? 'Section Hidden' : 'Hide Section'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetHighlights}
                    className="text-[10px] font-semibold text-amber-800 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Defaults</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {highlights.map((hl, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-zinc-200 text-zinc-700 flex items-center justify-center font-bold text-[10px] shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={hl}
                      onChange={(e) => handleUpdateHighlight(idx, e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveHighlight(idx)}
                      className="p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                      title="Remove highlight"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newHighlight}
                  onChange={(e) => setNewHighlight(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddHighlight();
                    }
                  }}
                  placeholder="Type new engineering highlight..."
                  className="flex-1 px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900"
                />
                <button
                  type="button"
                  onClick={handleAddHighlight}
                  disabled={!newHighlight.trim()}
                  className="px-3 py-1.5 bg-zinc-900 text-white font-semibold rounded-lg text-xs disabled:opacity-40 cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Location Connectivity Advantage */}
            <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-zinc-950 text-xs flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    <span>Location Connectivity Advantage</span>
                  </h4>
                  <p className="text-[11px] text-zinc-500">Commute corridors, expressways, transit &amp; airport proximity</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHideConnectivity(!hideConnectivity)}
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 cursor-pointer transition ${hideConnectivity
                        ? 'bg-amber-100 text-amber-950 border-amber-400 font-black'
                        : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                      }`}
                  >
                    {hideConnectivity ? <EyeOff className="w-3 h-3 text-amber-700" /> : <Eye className="w-3 h-3 text-zinc-500" />}
                    <span>{hideConnectivity ? 'Section Hidden' : 'Hide Section'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetConnectivity}
                    className="text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
                    title="Auto-detect nearest metro, expressways, IT hubs & healthcare within 5 km"
                  >
                    <Compass className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Auto-Detect</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {connectivity.map((cn, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-zinc-200 text-zinc-700 flex items-center justify-center font-bold text-[10px] shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={cn}
                      onChange={(e) => handleUpdateConnectivity(idx, e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveConnectivity(idx)}
                      className="p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                      title="Remove advantage"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newConnectivity}
                  onChange={(e) => setNewConnectivity(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddConnectivity();
                    }
                  }}
                  placeholder="Type new connectivity advantage..."
                  className="flex-1 px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900"
                />
                <button
                  type="button"
                  onClick={handleAddConnectivity}
                  disabled={!newConnectivity.trim()}
                  className="px-3 py-1.5 bg-zinc-900 text-white font-semibold rounded-lg text-xs disabled:opacity-40 cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Financial Cost Sheet */}
        {activeTab === 'financials' && (
          <div className="space-y-4 text-xs overflow-y-auto pr-1 flex-1 animate-in fade-in">
            <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-zinc-950 text-xs flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5 text-amber-600" />
                    <span>Statutory Landed Cost Sheet</span>
                  </h4>
                  <p className="text-[11px] text-zinc-500">Configure public breakdown of taxes, stamp duties, and landed outlay</p>
                </div>
                <button
                  type="button"
                  onClick={() => setHideCostSheet(!hideCostSheet)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 border cursor-pointer ${hideCostSheet
                      ? 'bg-amber-100 text-amber-950 border-amber-400 font-black'
                      : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                    }`}
                >
                  {hideCostSheet ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5 text-zinc-500" />}
                  <span>{hideCostSheet ? 'Cost Sheet Hidden' : 'Hide Cost Sheet Tab'}</span>
                </button>
              </div>

              {/* Mode Selector */}
              <div className="flex items-center gap-2 p-1 bg-zinc-200/80 rounded-xl">
                <button
                  type="button"
                  onClick={() => setCostSheetMode('auto')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${costSheetMode === 'auto'
                      ? 'bg-white text-zinc-950 shadow-xs font-black'
                      : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                >
                  ⚡ Auto-Calculate (7% Stamp Duty + ₹30k Reg + GST)
                </button>
                <button
                  type="button"
                  onClick={() => setCostSheetMode('custom')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${costSheetMode === 'custom'
                      ? 'bg-white text-zinc-950 shadow-xs font-black'
                      : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                >
                  ✏️ Custom / Manual Override
                </button>
              </div>

              {costSheetMode === 'auto' ? (
                <div className="p-3 bg-white rounded-xl border border-zinc-200 space-y-1.5 text-[11px]">
                  <p className="font-semibold text-zinc-800">
                    Active Mode: <strong>Dynamic Statutory Calculator</strong>
                  </p>
                  <p className="text-zinc-500 leading-relaxed">
                    Values will be automatically computed based on the Quoted Price (<span className="font-bold text-zinc-800">{price || 'Price on Request'}</span>):
                  </p>
                  <ul className="list-disc list-inside text-zinc-600 space-y-0.5 pt-0.5">
                    <li>Base Agreement Value = Quoted Property Price</li>
                    <li>MahaRERA Stamp Duty = 7% of Base Value</li>
                    <li>Statutory Registration Charges = ₹30,000</li>
                    <li>GST = 0% (Ready to Move / OC) or 5% (Under-Construction)</li>
                    <li>Brokerage &amp; Advisory Fee = ₹0 (Zero Brokerage Mandate)</li>
                  </ul>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">Base Agreement Value</label>
                      <input
                        type="text"
                        value={customCostSheet.baseAgreementValue || ''}
                        onChange={(e) => setCustomCostSheet({ ...customCostSheet, baseAgreementValue: e.target.value })}
                        placeholder="e.g. ₹1.85 Cr"
                        className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">MahaRERA Stamp Duty (7%)</label>
                      <input
                        type="text"
                        value={customCostSheet.stampDuty || ''}
                        onChange={(e) => setCustomCostSheet({ ...customCostSheet, stampDuty: e.target.value })}
                        placeholder="e.g. ₹12.95 Lakh (7%)"
                        className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">Statutory Registration Charges</label>
                      <input
                        type="text"
                        value={customCostSheet.registrationCharges || ''}
                        onChange={(e) => setCustomCostSheet({ ...customCostSheet, registrationCharges: e.target.value })}
                        placeholder="e.g. ₹30,000"
                        className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">Goods &amp; Services Tax (GST)</label>
                      <input
                        type="text"
                        value={customCostSheet.gst || ''}
                        onChange={(e) => setCustomCostSheet({ ...customCostSheet, gst: e.target.value })}
                        placeholder="e.g. ₹0 (OC Received) or ₹9.25 Lakh (5%)"
                        className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">Brokerage &amp; Advisory Fee</label>
                      <input
                        type="text"
                        value={customCostSheet.brokerage || ''}
                        onChange={(e) => setCustomCostSheet({ ...customCostSheet, brokerage: e.target.value })}
                        placeholder="e.g. ₹0 (Zero Brokerage Mandate)"
                        className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs font-semibold text-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">Estimated Total Landed Outlay</label>
                      <input
                        type="text"
                        value={customCostSheet.totalLandedOutlay || ''}
                        onChange={(e) => setCustomCostSheet({ ...customCostSheet, totalLandedOutlay: e.target.value })}
                        placeholder="e.g. ₹1.98 Cr"
                        className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs font-bold text-amber-900 bg-amber-50/50"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Amenities & Purposes */}
        {activeTab === 'amenities' && (
          <div className="space-y-4 text-xs overflow-y-auto pr-1 flex-1 animate-in fade-in">
            {/* Lifestyle Amenities Manager */}
            <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-zinc-950 text-xs flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Lifestyle &amp; Infrastructure Amenities ({amenitiesList.length})</span>
                  </h4>
                  <p className="text-[11px] text-zinc-500">Pick from presets or add custom property amenities</p>
                </div>
                <button
                  type="button"
                  onClick={() => setHideAmenities(!hideAmenities)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 border cursor-pointer ${hideAmenities
                      ? 'bg-amber-100 text-amber-950 border-amber-400 font-black'
                      : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                    }`}
                >
                  {hideAmenities ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5 text-zinc-500" />}
                  <span>{hideAmenities ? 'Amenities Hidden' : 'Hide Amenities Tab'}</span>
                </button>
              </div>

              {/* Active Amenities Chips */}
              <div className="flex flex-wrap gap-1.5 min-h-12 p-2 bg-white rounded-xl border border-zinc-200">
                {amenitiesList.length === 0 ? (
                  <span className="text-[11px] text-zinc-400 self-center">No amenities added yet. Click presets below to add.</span>
                ) : (
                  amenitiesList.map((am) => (
                    <span
                      key={am}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-950 border border-amber-300"
                    >
                      <CheckCircle2 className="w-3 h-3 text-amber-600" />
                      <span>{am}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAmenity(am)}
                        className="text-amber-800 hover:text-rose-600 ml-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              {/* Quick Presets */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold text-zinc-600 uppercase tracking-wide">Quick Add Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_AMENITIES.map((preset) => {
                    const isAdded = amenitiesList.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          if (isAdded) {
                            handleRemoveAmenity(preset);
                          } else {
                            handleAddAmenity(preset);
                          }
                        }}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition cursor-pointer border ${isAdded
                            ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
                            : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-200'
                          }`}
                      >
                        {isAdded ? `✓ ${preset}` : `+ ${preset}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Add Custom Amenity Input */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newAmenity}
                  onChange={(e) => setNewAmenity(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAmenity(newAmenity);
                    }
                  }}
                  placeholder="Type custom amenity name..."
                  className="flex-1 px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900"
                />
                <button
                  type="button"
                  onClick={() => handleAddAmenity(newAmenity)}
                  disabled={!newAmenity.trim()}
                  className="px-3 py-1.5 bg-zinc-900 text-white font-semibold rounded-lg text-xs disabled:opacity-40 cursor-pointer"
                >
                  + Add Amenity
                </button>
              </div>
            </div>

            {/* Suitable Business Purposes (Multi-Select) */}
            <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200 space-y-2">
              <BusinessPurposesMultiSelect
                selectedIds={selectedPurposes}
                onChange={setSelectedPurposes}
              />
            </div>
          </div>
        )}

        {/* Tab 5: MahaRERA & Legal Title Clearance */}
        {activeTab === 'compliance' && (
          <div className="space-y-4 text-xs overflow-y-auto pr-1 flex-1 animate-in fade-in">
            <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-zinc-950 text-xs flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>MahaRERA &amp; Legal Title Clearance</span>
                  </h4>
                  <p className="text-[11px] text-zinc-500">Manage statutory RERA registration ID and legal clearance vetting status</p>
                </div>
                <button
                  type="button"
                  onClick={() => setHideComplianceTab(!hideComplianceTab)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 border cursor-pointer ${hideComplianceTab
                      ? 'bg-amber-100 text-amber-950 border-amber-400 font-black'
                      : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                    }`}
                >
                  {hideComplianceTab ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5 text-zinc-500" />}
                  <span>{hideComplianceTab ? 'Legal Tab Hidden' : 'Hide Legal Tab'}</span>
                </button>
              </div>

              {/* RERA ID Public Display Toggle */}
              <div className="p-3 bg-white rounded-xl border border-zinc-200 flex items-center justify-between">
                <div>
                  <span className="font-bold text-zinc-800 text-[11px] block">MahaRERA Registration ID Public Display</span>
                  <span className="text-[10px] text-zinc-500">
                    {hideRera ? 'RERA ID is hidden from public customers. Verification note will be displayed.' : 'RERA ID will be publicly displayed with copy button.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setHideRera(!hideRera)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 border cursor-pointer ${hideRera
                      ? 'bg-amber-100 text-amber-950 border-amber-400'
                      : 'bg-zinc-100 text-zinc-700 border-zinc-200 hover:bg-zinc-200'
                    }`}
                >
                  {hideRera ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5 text-zinc-500" />}
                  <span>{hideRera ? 'RERA ID Hidden' : 'Hide RERA ID'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">
                    MahaRERA Registration ID (leave blank if unassigned)
                  </label>
                  <input
                    type="text"
                    value={reraNumber}
                    onChange={(e) => setReraNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-lg font-mono text-xs"
                    placeholder="e.g. PRM/PUN/2026/... (or leave blank)"
                  />
                  {reraNumber ? (
                    <button
                      type="button"
                      onClick={() => setReraNumber('')}
                      className="mt-1 text-[10px] text-rose-600 hover:underline cursor-pointer"
                    >
                      Clear ID
                    </button>
                  ) : null}
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">Title Clearance Status Badge</label>
                  <input
                    type="text"
                    value={rpsStatus}
                    onChange={(e) => setRpsStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-lg text-xs text-emerald-800 font-semibold"
                    placeholder="e.g. 100% Clear Title • Zero Encumbrances"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 mb-1 text-[11px]">Legal Vetting &amp; Certification Statement</label>
                <textarea
                  rows={3}
                  value={legalVettingText}
                  onChange={(e) => setLegalVettingText(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-lg text-xs leading-relaxed"
                  placeholder="Statement regarding title investigation, environmental clearance, and commencement certification..."
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Media */}
        {activeTab === 'media' && (
          <div className="space-y-4 text-xs overflow-y-auto pr-1 flex-1 animate-in fade-in">
            {/* Multiple Photos Manager */}
            <div className="space-y-2.5 p-4 bg-zinc-50 rounded-2xl border border-zinc-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-amber-600" />
                  <span className="font-semibold text-zinc-800">Property Photos ({images.filter(Boolean).length} added)</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddImageSlot}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Another Photo</span>
                </button>
              </div>
              <p className="text-[11px] text-zinc-500">
                Upload local photos, drag and drop, or press Ctrl+V to paste screenshots directly. Photo #1 is the primary cover image.
              </p>

              {/* Interactive Drag, Drop & Paste Zone */}
              <div
                onPaste={(e) => handleImagePasteOrDrop(e)}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDrop={(e) => handleImagePasteOrDrop(e)}
                onClick={() => {
                  document.getElementById('hidden-bulk-file-input-edit')?.click();
                }}
                className="border-2 border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-100/60 rounded-xl p-3 text-center transition flex flex-col items-center justify-center gap-1 cursor-pointer group"
                title="Click to choose files or press Ctrl+V anywhere to paste screenshot"
              >
                <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                  <Upload className="w-4 h-4 text-amber-700" />
                  <span>Upload Photos, Drag &amp; Drop, or Paste Screenshot (Ctrl + V)</span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Supports multiple JPG, PNG, WEBP. Copied clipboard images (Ctrl+V) automatically upload and save.
                </p>
                <input
                  id="hidden-bulk-file-input-edit"
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    handleMultipleFileUpload(files);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Thumbnail Preview Strip */}
              {images.filter(Boolean).length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto py-1 px-1 bg-white rounded-xl border border-zinc-200">
                  {images.map((url, idx) => {
                    if (!url) return null;
                    return (
                      <div key={idx} className="relative shrink-0 w-16 h-12 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-100">
                        <img src={url} alt={`Photo #${idx + 1}`} className="w-full h-full object-cover" />
                        {uploadingSlots[idx] && (
                          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                            <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                          </div>
                        )}
                        <span className="absolute bottom-0.5 right-0.5 bg-black/80 text-[8px] font-bold text-white px-1 py-0.2 rounded">
                          {idx === 0 ? 'Cover' : `#${idx + 1}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Image Inputs List */}
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {images.map((url, index) => (
                  <div
                    key={index}
                    onPaste={(e) => handleImagePasteOrDrop(e, index)}
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onDrop={(e) => handleImagePasteOrDrop(e, index)}
                    className="flex items-center gap-2 p-2 rounded-xl bg-white border border-zinc-200"
                  >
                    <div className="w-12 h-10 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-200 shrink-0 flex items-center justify-center relative">
                      {uploadingSlots[index] ? (
                        <Loader2 className="w-4 h-4 text-amber-600 animate-spin" />
                      ) : url ? (
                        <img src={url} alt={`#${index + 1}`} className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-zinc-400" />
                      )}
                      <span className="absolute top-0.5 left-0.5 bg-zinc-900/80 text-[8px] font-bold text-white px-1 rounded">
                        #{index + 1}
                      </span>
                    </div>

                    <div className="relative flex-1 flex items-center">
                      <input
                        type="text"
                        value={url}
                        onChange={(e) => handleImageChange(index, e.target.value)}
                        onPaste={(e) => handleImagePasteOrDrop(e, index)}
                        placeholder={index === 0 ? "Cover Photo URL / Paste (Ctrl+V) / Upload" : `Photo #${index + 1} URL / Paste (Ctrl+V) / Upload`}
                        className="w-full pl-3 pr-8 py-1.5 text-xs border border-zinc-200 bg-white rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                      />
                      <label className="absolute right-1 cursor-pointer p-1 text-zinc-400 hover:text-amber-600 rounded" title="Upload Local Photo">
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleFileUpload(index, file);
                          }}
                        />
                      </label>
                    </div>

                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMakeCover(index)}
                        className="p-1.5 text-zinc-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition shrink-0 cursor-pointer"
                        title="Set as Cover Photo"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemoveImageSlot(index)}
                      className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition shrink-0 cursor-pointer"
                      title="Remove Photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* 1 Video Walkthrough Tour */}
            <div className="space-y-2 p-4 bg-zinc-50 rounded-2xl border border-zinc-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-amber-600" />
                  <span className="font-semibold text-zinc-800">Video Walkthrough (1 Video)</span>
                </div>
                {videoUrl ? (
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    Video Attached
                  </span>
                ) : (
                  <span className="text-[10px] font-medium text-zinc-400">
                    No video
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500">
                Paste any YouTube link (watch, share, shorts, live, or embed code), Vimeo, or direct MP4 URL.
              </p>

              <div className="relative flex items-center">
                <input
                  type="text"
                  value={videoUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    const parsed = parseAndNormalizeVideoUrl(val);
                    if (val.includes('<iframe') && parsed.isValid && parsed.normalizedUrl) {
                      setVideoUrl(parsed.normalizedUrl);
                    } else {
                      setVideoUrl(val);
                    }
                  }}
                  placeholder="e.g. https://www.youtube.com/watch?v=... or https://youtu.be/... or shorts"
                  className="w-full pl-3 pr-8 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-zinc-400 bg-white"
                />
                {videoUrl && (
                  <button
                    type="button"
                    onClick={() => setVideoUrl('')}
                    className="absolute right-2 text-zinc-400 hover:text-rose-600"
                    title="Clear video"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Live Video Preview Box */}
              {videoUrl.trim().length > 0 && (() => {
                const parsed = parseAndNormalizeVideoUrl(videoUrl);
                return (
                  <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2 mt-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold flex items-center gap-1.5 text-zinc-800">
                        {parsed.type === 'youtube' && <span className="text-red-600 font-extrabold flex items-center gap-1">▶ YouTube Video</span>}
                        {parsed.type === 'vimeo' && <span className="text-sky-600 font-extrabold flex items-center gap-1">▶ Vimeo Video</span>}
                        {parsed.type === 'direct' && <span className="text-emerald-600 font-extrabold flex items-center gap-1">▶ Direct MP4 Video</span>}
                        {parsed.type === 'unknown' && <span className="text-amber-600 font-extrabold flex items-center gap-1">⚠️ Web Video</span>}
                      </span>
                      {parsed.isValid ? (
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                          ✓ Valid &amp; Playable
                        </span>
                      ) : (
                        <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full">
                          Invalid Link
                        </span>
                      )}
                    </div>

                    {parsed.isValid && parsed.embedUrl && (
                      <div className="relative aspect-video w-full max-w-sm rounded-lg overflow-hidden bg-black border border-zinc-300 shadow-xs">
                        {parsed.type === 'youtube' || parsed.type === 'vimeo' ? (
                          <iframe
                            src={parsed.embedUrl.replace('autoplay=1', 'autoplay=0')}
                            className="w-full h-full border-0"
                            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                            title="Video Walkthrough Preview"
                          />
                        ) : (
                          <video
                            src={parsed.embedUrl}
                            controls
                            className="w-full h-full object-contain"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-100 shrink-0">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || isUploadingAny}
            className="px-5 py-2 text-xs font-bold text-white bg-black hover:bg-zinc-800 rounded-xl transition shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : isUploadingAny ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Uploading Photos...</span>
              </>
            ) : (
              <span>Save Changes</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AddLocationModal({
  isOpen,
  onClose,
  onAdd
}: {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (data: { name: string; city: string; state: string; description: string }) => void;
}) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('Pune');
  const [state, setState] = useState('Maharashtra');
  const [description, setDescription] = useState('');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-zinc-200 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-700" />
            <div>
              <h3 className="font-bold text-zinc-900 text-base">Add Locality / Corridor</h3>
              <p className="text-[11px] text-zinc-500">Adds new geographical filter option to public website</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-zinc-700 mb-1">Locality / Area Name *</label>
            <input
              type="text"
              placeholder="e.g. Viman Nagar, Kharadi, Hinjewadi, Model Colony"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-zinc-700 mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block font-medium text-zinc-700 mb-1">State</label>
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1">Corridor Description</label>
            <textarea
              rows={2}
              placeholder="e.g. Affluent IT hub & residential corridor..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-100">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 rounded-lg transition"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              if (!name.trim()) return alert('Please enter locality name');
              onAdd({ name: name.trim(), city: city.trim(), state: state.trim(), description: description.trim() });
              setName('');
              setDescription('');
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-black hover:bg-zinc-800 rounded-lg transition shadow-xs"
          >
            Save Locality
          </button>
        </div>
      </div>
    </div>
  );
}

// ================= ADD PROPERTY TYPE MODAL =================
export function AddPropertyTypeModal({
  isOpen,
  onClose,
  onAdd
}: {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (data: { name: string; description: string }) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-zinc-200 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-amber-700" />
            <div>
              <h3 className="font-bold text-zinc-900 text-base">Add Typology / Property Type</h3>
              <p className="text-[11px] text-zinc-500">Adds new classification filter to public website</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-zinc-700 mb-1">Typology Name *</label>
            <input
              type="text"
              placeholder="e.g. Commercial Office, Luxury Penthouse, Sky Villa, Duplex"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1">Description</label>
            <textarea
              rows={2}
              placeholder="e.g. Grade-A commercial workspace, duplex sky residence..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-100">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 rounded-lg transition"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              if (!name.trim()) return alert('Please enter typology name');
              onAdd({ name: name.trim(), description: description.trim() });
              setName('');
              setDescription('');
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-black hover:bg-zinc-800 rounded-lg transition shadow-xs"
          >
            Save Typology
          </button>
        </div>
      </div>
    </div>
  );
}


// ================= COMMAND PALETTE (⌘K) =================
export function CommandPalette({
  isOpen,
  onClose,
  onNavigate
}: {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (target: string) => void;
}) {
  const [query, setQuery] = useState('');

  const commands = [
    { id: 'dashboard', title: 'Dashboard Overview', category: 'Navigation', icon: Layout },
    { id: 'properties', title: 'Properties (248)', category: 'Navigation', icon: Building },
    { id: 'projects', title: 'Active Projects (24)', category: 'Navigation', icon: Building2 },
    { id: 'homepage-editor', title: 'Homepage Live Section Manager', category: 'CMS', icon: Layout },
    { id: 'blog-posts', title: 'Published Blogs & Insights', category: 'Editorial', icon: FileEdit },
    { id: 'enquiries', title: 'Public Enquiries (128)', category: 'CRM', icon: Search },
    { id: 'public-site', title: 'Visit Public Site (anvrealty.com)', category: 'Quick Action', icon: ExternalLink }
  ];

  const filtered = commands.filter((c) =>
    c.title.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
        else onClose(); // parent handles toggling
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-xl w-full border border-zinc-200 shadow-2xl overflow-hidden">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-zinc-100">
          <Search className="w-5 h-5 text-zinc-400" />
          <input
            type="text"
            placeholder="Type a command, search properties, sections, or pages..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            className="flex-1 text-sm bg-transparent outline-hidden text-zinc-900 placeholder-zinc-400"
          />
          <span className="text-[10px] font-mono text-zinc-400 border border-zinc-200 px-1.5 py-0.5 rounded">
            ESC
          </span>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-400">
              No matching commands or pages found.
            </div>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-zinc-100 text-left transition group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-1.5 rounded-lg bg-zinc-100 group-hover:bg-white text-zinc-600 transition">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-zinc-900">{item.title}</p>
                      <p className="text-[10px] text-zinc-400">{item.category}</p>
                    </div>
                  </div>
                  <span className="text-[10px] text-zinc-400 font-mono">Jump →</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

// ================= LIVE PREVIEW MODAL =================
export function LivePreviewModal({
  isOpen,
  onClose
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950/80 backdrop-blur-md animate-in fade-in">
      {/* Modal Top Bar */}
      <div className="h-14 bg-zinc-900 border-b border-zinc-800 px-6 flex items-center justify-between text-white">
        <div className="flex items-center gap-3">
          <span className="font-bold text-sm tracking-tight text-white">ANV Live Preview</span>
          <span className="text-xs text-zinc-400 border-l border-zinc-800 pl-3">
            Public Website Sandbox
          </span>
        </div>

        {/* Viewport switchers */}
        <div className="flex items-center gap-1 bg-zinc-800/80 p-1 rounded-lg border border-zinc-700">
          <button
            onClick={() => setDevice('desktop')}
            className={`p-1.5 rounded text-xs flex items-center gap-1.5 transition ${device === 'desktop' ? 'bg-zinc-700 text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
          >
            <Laptop className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Desktop</span>
          </button>
          <button
            onClick={() => setDevice('tablet')}
            className={`p-1.5 rounded text-xs flex items-center gap-1.5 transition ${device === 'tablet' ? 'bg-zinc-700 text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
          >
            <Tablet className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tablet</span>
          </button>
          <button
            onClick={() => setDevice('mobile')}
            className={`p-1.5 rounded text-xs flex items-center gap-1.5 transition ${device === 'mobile' ? 'bg-zinc-700 text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mobile</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/"
            target="_blank"
            className="text-xs text-zinc-300 hover:text-white px-2.5 py-1 rounded bg-zinc-800 flex items-center gap-1"
          >
            <span>Open in Tab</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Frame Container */}
      <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-zinc-950">
        <div
          className={`transition-all duration-300 bg-white h-full rounded-xl overflow-hidden shadow-2xl border border-zinc-800 ${device === 'desktop'
              ? 'w-full max-w-7xl'
              : device === 'tablet'
                ? 'w-[768px]'
                : 'w-[390px]'
            }`}
        >
          <iframe
            src="/"
            title="Anv Reealty Preview"
            className="w-full h-full border-none"
          />
        </div>
      </div>
    </div>
  );
}
