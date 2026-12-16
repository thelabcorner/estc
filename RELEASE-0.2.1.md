# ESTC 0.2.1

Fix sharedBase64:auto deferred ESPACK composition overwriting a previously activated full ESB64 facade during repeated evaluation. Adds a regression for fresh and already-active codec states and a real sibling execution smoke for inline/shared modes. Verified with ESB64 1.4.0, ESPACK 0.5.1, ESON 1.4.1, ESARR 1.2.1 and ESMIN 1.0.1; both modes preserve full facade identity in Illustrator 31.0.1. The existing prerelease channel is retained. The --execute smoke requires a COMTool-compatible runner (ESTC_COMTOOL_COMPAT or sibling tooling).
