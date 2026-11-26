# Inject Feature Smoothing - Implementation Guide

## Overview
The inject feature has been enhanced to support **continuous body sizes** instead of just 7 discrete preset classes. You can now create any body size in the entire range from a 2 km asteroid to a full 696,000 km star, with smooth interpolation between all presets.

## What Changed

### 1. **ThreeScene.jsx** - Core Physics & Rendering
- **Renamed**: `SANDBOX_PRESETS` → `SANDBOX_PRESETS_ANCHORS` (7 reference objects)
- **Added**: `lerpColor()` - Interpolates colors smoothly between hex values
- **Added**: `getSandboxPreset(sizeIndex)` - Main interpolation function that:
  - Takes a normalized value (0-1) representing the full asteroid-to-star range
  - Maps it to the exact position between preset anchors
  - Interpolates all physical properties:
    - **Visual radius (r)**: Linear interpolation
    - **Physical radius (radiusAU)**: Linear interpolation
    - **Mass (massSolar)**: **Logarithmic** (important! ensures realistic physics across vastly different scales)
    - **Color (RGB)**: Component-wise linear interpolation
    - **Emissive properties**: Interpolated for consistent lighting
    - **Emissive intensity**: Linear interpolation

- **Updated**: `spawnCustomBody()` now supports both:
  - Legacy string keys (e.g., "comet") for backward compatibility
  - New continuous numeric values (0-1)

### 2. **SandboxPanel.jsx** - User Interface
- **Renamed**: `SIZES` → `SIZES_ANCHORS` (7 reference preset labels)
- **Added**: `getLabelForSize(normalizedSize)` - Generates smooth labels:
  - At exact presets: Shows preset name
  - Between presets: Shows "Asteroid → Comet → Dwarf Planet" etc.
- **Updated slider**:
  - **Old**: Discrete steps (0, 1, 2, 3... 6) mapping to exact preset keys
  - **New**: Continuous range 0-1 with 0.01 step precision (100 granular positions)
- **Backward compatible**: Converts legacy string keys to normalized values

### 3. **Explorer.jsx** - State Management
- **Updated initialization**: `sandboxSize` now stores normalized values (0-1)
- **Default value**: `0.2` (roughly comet-sized, good starting point)
- Previously: `"comet"` (string key)

---

## How It Works

### Interpolation System
The system uses **7 anchor presets** as reference points:

```
Index  Name            Size        Scale
─────────────────────────────────────────
0      Asteroid        ~2 km       0/6
1      Comet          ~30 km       1/6
2      Dwarf Planet   ~470 km      2/6
3      Moon           ~1,740 km    3/6
4      Planet         ~6,400 km    4/6
5      Gas Giant      ~70,000 km   5/6
6      Star           ~696,000 km  6/6
```

Any normalized size value (0-1) gets mapped proportionally:
- `0.0` = Asteroid (2 km)
- `0.5` = Between Planet and Gas Giant
- `1.0` = Star (696,000 km)
- `0.167` = Comet (1/6 of range)
- `0.833` = Between Gas Giant and Star (5/6 of range)

### Logarithmic Mass Scaling (Critical!)
Mass interpolates logarithmically, not linearly:

```javascript
massSolar = Math.exp(
  Math.log(lower.massSolar) + 
  (Math.log(upper.massSolar) - Math.log(lower.massSolar)) * localT
)
```

**Why?** The mass range spans 13+ orders of magnitude (2e-13 to 1.0 solar masses). Linear interpolation would make most of the slider correspond to tiny differences. Logarithmic scaling ensures smooth, realistic physics across the full range.

### Color Interpolation
Colors smoothly transition between presets at the hex level:
- Extracts R, G, B components
- Interpolates each separately
- Recombines into new hex color

---

## Usage Examples

### For End Users
1. Toggle "Inject a Body" in the sandbox panel
2. Drag the body size slider left-right
3. You'll see the label update smoothly: "Asteroid → Comet → Dwarf Planet"
4. Click and drag on the ecliptic plane to fire the body at that size

### For Developers - Accessing Presets Programmatically
```javascript
// Get a preset at any size in the 0-1 range
const tinyAsteroid = getSandboxPreset(0.05);    // Very small
const earthLike = getSandboxPreset(0.67);       // Near Earth
const superMassiveStar = getSandboxPreset(0.95); // Almost a star

// These objects have all the properties you need:
// - r (visual radius)
// - radiusAU (physical radius)
// - massSolar (mass in solar masses)
// - color, emissive, emissiveIntensity
```

---

## Physics Integrity

All interpolated bodies maintain realistic physics:

1. **Mass-Radius Relationship**: Both scale smoothly and proportionally
2. **Collision Detection**: Uses interpolated `radiusAU` for accurate sphere geometry
3. **N-body Simulation**: Real gravity acts on all values across the continuous spectrum
4. **Visual Consistency**: Mesh size (`r`) scales with physical size, so small bodies look small

---

## Backward Compatibility

The system gracefully handles old code:
- If `sandboxSize = "comet"` (string), it auto-converts to normalized value
- Old presets still work, they're just mapped to the new system
- No breaking changes to the API

---

## Performance Considerations

- ✅ Interpolation is computed once per body spawn (negligible cost)
- ✅ No real-time calculations needed during simulation
- ✅ Color lerp is O(1) and very fast
- ✅ Logarithmic math is standard and well-optimized

---

## Testing Checklist

- [ ] Drag slider: labels should smoothly transition
- [ ] Spawn body at min (0.0): Very small asteroid
- [ ] Spawn body at max (1.0): Full solar mass star
- [ ] Spawn body at 0.5: Should be between planet and giant
- [ ] Verify colors smoothly blend between anchor presets
- [ ] Check that injected bodies properly affect gravity
- [ ] Verify collision detection works at all sizes
- [ ] Test on mobile (drag-to-fire should work at any size)

---

## Future Enhancements

Possible improvements:
1. **Density controls**: Allow changing composition (rock vs. gas vs. exotic)
2. **Color presets**: Let users pick body color independently
3. **Presets UI**: Show all 7 anchor presets as buttons for quick access
4. **Physics presets**: Different mass-to-size ratios (asteroid vs. neutron star)
5. **Persistence**: Save custom body configurations

---

## Files Modified

1. `src/components/ThreeScene.jsx` - Core interpolation engine
2. `src/components/SandboxPanel.jsx` - UI slider and labeling
3. `src/pages/Explorer.jsx` - State initialization

## Summary of Changes

| Aspect | Before | After |
|--------|--------|-------|
| Body sizes | 7 discrete | ∞ continuous |
| Slider granularity | 7 positions | 101 positions (0.01 step) |
| Size representation | String key | Normalized 0-1 float |
| Label smoothing | N/A | Shows transitions |
| Color interpolation | N/A | Full RGB lerp |
| Mass scaling | N/A | Logarithmic |
| Physics accuracy | Good | Excellent across full range |

Enjoy the smoother inject feature! 🚀
