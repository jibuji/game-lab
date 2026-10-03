#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把 data-*.json 打成人类可读的摘要（critic-analyze.py 的输出后处理）。"""
import json
import os
import sys
import traceback


def main():
    path = sys.argv[1]
    which = sys.argv[2] if len(sys.argv) > 2 else "all"
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    r = d["results"][0]
    P = print
    P("=" * 78)
    P("FILE %s | %d ch %d Hz %d bit | %.4f s" % (
        r["file"], r["channels"], r["sample_rate"], r["bit_depth"], r["duration_s"]))
    P("=" * 78)

    if which in ("all", "clip"):
        P("\n--- CLIP / CLICKS ---")
        c = r["clipping"]
        for k in ("samples_ge_1.000", "samples_ge_0.999", "samples_ge_0.990",
                  "full_scale_samples", "longest_full_scale_run",
                  "dc_offset_L", "dc_offset_R", "click_threshold",
                  "click_count", "click_near_seam"):
            P("  %-24s %s" % (k, c[k]))
        P("  click_times_s: %s" % c["click_times_s"])

    if which in ("all", "seam"):
        P("\n--- LOOP SEAM ---")
        s = r["seam"]
        for ch in ("L", "R", "M"):
            v = s[ch]
            P("  [%s] seam=%.3e mean_adj=%.3e median_adj=%.3e p999=%.3e | seam/mean=%.3f seam/median=%.3f seam/p999=%.3f"
              % (ch, v["seam_sample_diff"], v["mean_abs_adj_diff"], v["median_abs_adj_diff"],
                 v["p999_abs_adj_diff"], v["seam_over_mean"], v["seam_over_median"], v["seam_over_p999"]))
        P("  seam_local_20ms_mean=%.3e  seam_over_local=%.3f" %
          (s["seam_local_20ms_mean_abs_diff"], s["seam_over_local"]))
        P("  seam_step_M=%.3e (=%.1f dBFS)" % (s["seam_step_M"], 20 * __import__("math").log10(max(s["seam_step_M"], 1e-12))))
        P("  head1s x tail1s corr (M) = %.4f ; (L x R head1s) = %.4f"
          % (s["head1s_tail1s_corr_M"], s["head1s_tail1s_corr_LR"]))
        P("  tail50ms RMS=%.2f dB  head50ms RMS=%.2f dB  jump=%+.2f dB"
          % (s["tail50ms_rms_db"], s["head50ms_rms_db"], s["seam_level_jump_db"]))

    if which in ("all", "dyn"):
        P("\n--- DYNAMICS ---")
        y = r["dynamics"]
        for k in ("peak_L_db", "peak_R_db", "peak_M_db", "peak_time_s",
                  "rms_L_db", "rms_R_db", "rms_M_db", "crest_db",
                  "per1s_spread_db", "per1s_p95_p10_db", "per100ms_spread_db",
                  "lra_approx_1s_p10_p95", "lra_approx_1s_p10_p95_fullrange"):
            P("  %-32s %s" % (k, y[k]))
        P("  per1s_rms_db: %s" % y["per1s_rms_db"])
        P("  spectral_centroid_hz: %s" % r.get("spectral_centroid_hz"))

    if which in ("all", "bars"):
        P("\n--- PER-BAR (2.0 s each) ---")
        P("  bar  t_s    rms    peak  | sub    low    lomid  midlow  mid    midhi  pres   air8   air16")
        for b in r["bars"]:
            P("  %3d %6.1f %7.2f %7.2f | %6.1f %6.1f %6.1f %6.1f %6.1f %6.1f %6.1f %6.1f %6.1f" % (
                b["bar"], b["t_s"], b["rms_db"], b["peak_db"],
                b["b_sub"], b["b_low"], b["b_lomid"], b["b_midlow"],
                b["b_mid"], b["b_midhi"], b["b_pres"], b["b_air8"], b["b_air16"]))
        P("\n  GLOBAL BANDS: %s" % r["bands"])

    if which in ("all", "rhythm"):
        P("\n--- RHYTHM ---")
        y = r["rhythm"]
        P("  stft %s" % r["stft"])
        for p in y["acf"]["peaks"][:8]:
            P("  acf peak lag=%8.4f s  r=%.4f" % (p["lag_s"], p["r"]))
        P("  top r=%.4f @ %.4f s | bpm_if_quarter=%s bpm_if_half_bar=%s"
          % (y["acf"]["top_r"], y["acf"]["top_lag_s"],
             y["acf"]["bpm_if_lag_is_quarter"], y["acf"]["bpm_if_lag_is_half_bar"]))
        if "drift_windows" in y:
            P("  drift windows (4s each): %s" % y["drift_windows"])
            P("  lag spread=%.2f ms std=%.2f ms  max dev vs ideal 1.000s = %.2f ms  r in [%.3f, %.3f]"
              % (y["drift_lag_ms_spread"], y["drift_lag_ms_std"],
                 y["drift_vs_ideal_1s_ms_max"], y["drift_r_min"], y["drift_r_max"]))
        P("  onset_count=%s  grid dev mean=%.2f ms rms=%.2f ms max=%.2f ms"
          % (y.get("onset_count"), y.get("onset_grid_dev_ms_mean", -1),
             y.get("onset_grid_dev_ms_rms", -1), y.get("onset_grid_dev_ms_max", -1)))

    if which in ("all", "stereo"):
        P("\n--- STEREO ---")
        s = r["stereo"]
        P("  global L/R corr = %.4f" % s["global_corr"])
        P("  side/mid (time) = %.2f dB ; L-R rms %.2f dB ; L+R rms %.2f dB"
          % (s["side_mid_time_db"], s["L_minus_R_rms_db"], s["L_plus_R_rms_db"]))
        P("  corr curve (0.25s): min=%.3f max=%.3f mean=%.3f std=%.3f p10=%.3f p90=%.3f  >0.9:%.1f%%  <0:%.1f%%"
          % (s["corr_curve_stats"]["min"], s["corr_curve_stats"]["max"], s["corr_curve_stats"]["mean"],
             s["corr_curve_stats"]["std"], s["corr_curve_stats"]["p10"], s["corr_curve_stats"]["p90"],
             100 * s["corr_curve_stats"]["frac_windows_gt_0.9"],
             100 * s["corr_curve_stats"]["frac_windows_lt_0.0"]))
        cc = s["corr_curve_250ms"]
        P("  corr curve: %s" % " ".join("%.2f" % x["corr"] for x in cc))
        P("  SM by band (complex spectrum, nfft=%d):" % s["SM_nfft"])
        for k, v in s["SM_by_band"].items():
            P("    %-8s %-12s S/M = %+7.2f dB   (mid %.1f dB, side %.1f dB)"
              % (k, v["band"], v["SM_complex_db"], v["mid_db"], v["side_db"]))

    if which in ("all", "hf"):
        P("\n--- HIGH FREQ ---")
        h = r["highfreq"]
        for k in sorted(h):
            if k.startswith("band_"):
                P("  %-30s %s" % (k, h[k]))
            elif k.startswith("flatness"):
                P("  %-30s %s" % (k, h[k]))
        P("  air8 - air16 = %s dB" % h["air8_minus_air16_db"])
        P("  peaks>6dB prominence: %d | Q>100: %d | Q>300: %d"
          % (h["peak_count_prom_gt_6dB"], h["peak_count_gt_Q100"], h["peak_count_gt_Q300"]))
        P("  top by prominence:")
        for p in h["narrowband_peaks_top_by_prominence"][:10]:
            P("    f=%9.1f Hz  Q=%7.1f  prom=%6.2f dB  amp=%.2f dB"
              % (p["f_hz"], p["Q"], p["prominence_db"], p["amp_db"]))
        P("  highest Q:")
        for p in h["highest_Q_peaks"][:8]:
            P("    f=%9.1f Hz  Q=%7.1f  prom=%6.2f dB  amp=%.2f dB"
              % (p["f_hz"], p["Q"], p["prominence_db"], p["amp_db"]))

    if which in ("all", "sim"):
        P("\n--- SELF-SIMILARITY ---")
        s = r["selfsim"]
        A = s["A_barsim_2s_8band"]
        P("  A) 2s-bar 8-band energy sim: offdiag_mean=%.4f p95=%.4f last_vs_first=%.4f min_pair=%.4f"
          % (A["offdiag_mean"], A["offdiag_p95"], A["last_vs_first"], A["min_pair"]))
        P("     matrix:")
        for i, row in enumerate(A["matrix"]):
            P("      bar%2d %s" % (i, " ".join("%6.2f" % v for v in row)))
        B = s["B_envelope_2s_hop250ms"]
        P("  B) 2s log-RMS envelope sim: n=%d (%d pts each) offdiag_mean=%.4f p95=%.4f first_vs_last=%.4f adjacent=%.4f"
          % (B["n_segments"], B["samples_per_segment"], B["offdiag_mean"],
             B["offdiag_p95"], B["last_vs_first"], B["adjacent_mean"]))
        P("     per-bar deviation from mean loudness profile (dB rms): %s"
          % B["per_bar_deviation_from_mean_profile_db_rms"])


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
