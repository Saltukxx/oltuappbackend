# Zod Version Considerations

## Current Versions

| Package | Zod Version | Notes |
|---------|-------------|-------|
| Backend | `^3.23.8` | Stable, widely supported |
| Mobile | `^4.2.1` | Latest major version |

## Compatibility Analysis

### Breaking Changes in Zod 4.x

Zod 4.0 introduced several breaking changes:

1. **Schema inference changes**: `z.infer<>` behavior slightly changed
2. **Error messages**: Default error message format updated
3. **`.transform()` return types**: More strict typing
4. **`.refine()` signature**: Changed for better type inference

### Why Different Versions?

- **Backend (v3.x)**: More conservative for stability; validation runs on server
- **Mobile (v4.x)**: Uses latest features; form validation on client

### Current Impact

✅ **No issues observed** - The schemas are independent:
- Backend validates API requests
- Mobile validates forms locally
- No shared schema files between projects

### Recommendations

#### Option 1: Keep Current (Recommended)
Keep versions as-is since:
- No schema sharing between projects
- Both versions are stable
- No runtime compatibility issues

#### Option 2: Align to v3.x (Conservative)
```bash
# In mobile directory
npm install zod@^3.23.8
```

#### Option 3: Align to v4.x (Modern)
```bash
# In backend directory
npm install zod@^4.2.1
```

Then update any breaking patterns in `src/validators/`.

## Schema Compatibility Checklist

If aligning versions, verify these patterns:

```typescript
// v3.x → v4.x changes:

// 1. Default values: z.string().default() → z.default()
z.string().default("value") // v3
z.default("value").pipe(z.string()) // v4 (if strict mode)

// 2. Optional + nullable combined
z.string().optional().nullable() // v3
z.string().nullish() // v4 (preferred)

// 3. Transform return types
z.string().transform(v => parseInt(v)) // Both, but v4 is stricter
```

## Conclusion

The version mismatch is **low risk** for this project structure. Consider aligning only if:
- Introducing shared validation schemas
- Encountering specific type inference issues
- Team preference for consistency
