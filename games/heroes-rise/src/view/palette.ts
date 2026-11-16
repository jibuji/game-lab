// Color palette Yt (original bundle 25924) + shared material uniforms fs +
// grade defaults k0 + the CustomToneMapping patch ($M / lL). Literal data port.
import {
  Color,
  CustomToneMapping,
  DataTexture,
  NearestFilter,
  NoColorSpace,
  RGBAFormat,
  ShaderChunk,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
} from "three";

export const Yt = {
  blue: {
    main: 4165631,
    light: 11064575,
    dark: 1916826,
    glow: 3713279,
    stone: 12832224,
    stoneDark: 8688822,
    trim: 15251530,
    plaza: 9413318,
  },
  red: {
    main: 16730942,
    light: 16756890,
    dark: 9314076,
    glow: 16734774,
    stone: 5917264,
    stoneDark: 3024169,
    trim: 15768124,
    plaza: 5917264,
  },
  neutral: {
    main: 14861930,
    light: 16773296,
    dark: 8020528,
    glow: 16767088,
    stone: 10133672,
    stoneDark: 6054508,
    trim: 14206608,
    plaza: 9210504,
  },
  player: {
    main: 11992924,
    light: 15138736,
    dark: 5213980,
    glow: 14221178,
    stone: 15133685,
    stoneDark: 11122383,
    trim: 15777872,
    plaza: 9413318,
  },
  env: {
    sun: 16770740,
    sky: 11981055,
    bounce: 12758660,
    fog: 13624048,
    haze: 14149365,
    horizon: 14676479,
    zenith: 6269166,
    cloud: 16777215,
    cloudShade: 11125990,
    grass: 7314762,
    grassWarm: 10728536,
    grassCool: 5214050,
    grassDark: 4026438,
    cliffGrass: 5935440,
    cliffGrassLight: 7313998,
    lane: 12628109,
    laneAlt: 11576722,
    laneDark: 9730127,
    laneGrout: 7232068,
    dirt: 9073488,
    dirtDark: 7232068,
    sand: 13287318,
    rock: 8354950,
    rockDark: 5986920,
    rockLight: 11117471,
    rockWarm: 13221798,
    moss: 5933650,
    waterShallow: 8380630,
    water: 3123140,
    waterDeep: 1798044,
    foam: 15925243,
    caustic: 13172720,
    reed: 9416266,
    reedTip: 14277002,
    reedDark: 5077548,
    canopy: 4165470,
    canopyLight: 10276698,
    canopyDark: 2056012,
    trunk: 7228732,
    crystal: 3523839,
    crystalDeep: 5926143,
    starGold: 16766586,
    ember: 16742972,
    frost: 7327999,
    abyss: 10514687,
    amber: 16757575,
    glowCyan: 6285512,
    violet: 10779903,
    petalWhite: 16774112,
    petalPink: 16765408,
    outline: 1778227,
    shadeUnit: 12898559,
    shadeRock: 15133183,
    rimWarm: 16771524,
    kickCool: 12575487,
  },
} as const;

export const aL = 0.45; // KIT_SIDE_FILL
export const yl = 64; // light tint texture spans +-64 m
export const BM = 1.6; // KIT_LIGHT_TINT_GAIN

// Light tint textures are authored in sRGB bytes; sampled raw.
const TINT_COLOR_SPACE = NoColorSpace;

const neutralTint = () => {
  const n = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat, UnsignedByteType);
  n.name = "moba.lightTint.neutral";
  n.colorSpace = TINT_COLOR_SPACE;
  n.minFilter = n.magFilter = NearestFilter;
  n.generateMipmaps = false;
  n.needsUpdate = true;
  return n;
};

// Shared uniforms store fs (26031): single uTime/uWind instance mutated per frame.
export const fs = {
  uTime: { value: 0 },
  uWind: { value: new Vector4(0.82, -0.57, 1, 1) },
  uShadeTint: { value: new Color(Yt.env.shadeUnit) },
  uShadeTintGround: { value: new Color().setRGB(1, 0.95, 1.1) },
  uKickDir: { value: new Vector2(0.78, 0.62).normalize() },
  uKickColor: { value: new Color(Yt.env.kickCool).multiplyScalar(1.15) },
  tLightTint: { value: neutralTint() },
};

export function nb(tex: DataTexture | null): void {
  (fs.tLightTint.value as DataTexture) = tex ?? neutralTint();
}

export function oL(dt: number): void {
  fs.uTime.value += Math.min(dt, 0.1);
}

// Grade defaults k0 (26077) and the ACES+grade CustomToneMapping body lL.
export const rL = CustomToneMapping;
export const k0 = {
  contrast: 1.08,
  pivot: 0.42,
  saturation: 1.06,
  vibrance: 0.07,
};

const lL = `vec3 CustomToneMapping( vec3 color ) {
	const float StartCompression = 0.76;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak >= StartCompression ) {
		float d = 1.0 - StartCompression;
		float newPeak = 1.0 - d * d / ( peak + d - StartCompression );
		color *= newPeak / peak;
		float g = 1.0 - 1.0 / ( Desaturation * ( peak - newPeak ) + 1.0 );
		color = mix( color, vec3( newPeak ), g );
	}
	#ifdef TONE_MAPPING
	// Only materials that render straight to the screen get the base grade folded in
	// (with post enabled the FinalPass does the grading instead).
	const float Pivot = ${Math.pow(k0.pivot, 2.2).toFixed(4)};
	color = Pivot * pow( max( color, vec3( 0.0 ) ) / Pivot, vec3( ${k0.contrast.toFixed(3)} ) );
	float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	float mx = max( color.r, max( color.g, color.b ) );
	float mn = min( color.r, min( color.g, color.b ) );
	color = max( mix( vec3( l ), color, ${k0.saturation.toFixed(3)} + ${k0.vibrance.toFixed(3)} * ( 1.0 - ( mx - mn ) / max( mx, 1e-4 ) ) ), vec3( 0.0 ) );
	#endif
	return color;
}`;

// $M (26089): swap three's identity CustomToneMapping for the ACES variant.
export function $M(): void {
  const chunk = ShaderChunk.tonemapping_pars_fragment;
  if (chunk.includes("StartCompression = 0.76")) return;
  const target = "vec3 CustomToneMapping( vec3 color ) { return color; }";
  if (chunk.includes(target)) {
    ShaderChunk.tonemapping_pars_fragment = chunk.replace(target, lL);
  } else {
    console.warn("[moba] CustomToneMapping default not found; tone mapping not installed");
  }
}
$M();

// Directional sun kit (27745): shared by lights + terrain shadow fit.
export const as = new Vector3(-0.66, 1, 0.36).normalize();
export const mf = new Vector2(-as.x, -as.z).normalize();
export const KL = Math.hypot(as.x, as.z) / as.y;
