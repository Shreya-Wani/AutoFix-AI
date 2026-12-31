# Internship submission checklist

## Links for the submission reply

- [Demo MP4 · 3 minutes 18 seconds](https://raw.githubusercontent.com/Shreya-Wani/AutoFix-AI/main/docs/demo/AutoFix-AI.mp4) · [Video file on GitHub](https://github.com/Shreya-Wani/AutoFix-AI/blob/main/docs/demo/AutoFix-AI.mp4)
- [Repository and README](https://github.com/Shreya-Wani/AutoFix-AI) · [Full Git history](https://github.com/Shreya-Wani/AutoFix-AI/commits/main/)
- [Decisions, limitations and remaining work](https://github.com/Shreya-Wani/AutoFix-AI/blob/main/docs/DECISIONS.md)
- [AI log](https://github.com/Shreya-Wani/AutoFix-AI/blob/main/docs/AI_LOG.md) · [Sanitized project chat](https://github.com/Shreya-Wani/AutoFix-AI/blob/main/docs/CHAT.md)
- [Video prompts and transcript](https://github.com/Shreya-Wani/AutoFix-AI/blob/main/docs/demo/README.md) · [Recordings and measurements](https://github.com/Shreya-Wani/AutoFix-AI/tree/main/docs/evidence/phase8)

## Review checklist

- [x] README includes setup, agent, observed model, timing, cost disclosure and a reproducible bug.
- [x] Full Git history preserves three real repair commits. Both non-release outcomes have saved measurements.
- [x] Production build passed. The test run passed 17 backend checks, 20 cart regressions, 13 browser tests, 2 usage tests, 1 queue recovery test, 1 release and undo test and 5 evidence checks.
- [x] Edge played the finished 1600 × 1080 MP4 to completion. It includes AI voice-over and optional English captions. The quantity run is continuous. Three shorter clips label the omitted waiting time.
- [x] The demo explains the architecture at 00:14, full quantity loop at 00:31, arithmetic and undo at 00:58, contrast at 01:14, ambiguity at 01:36, rejected shipping fix at 01:51, replay at 02:12, retry at 02:29 and design trade-offs at 02:56.
- [ ] Applicant reviews the final video and replies to the original internship contact with the links above before the assigned deadline.

## Interview and live walkthrough notes

- Use a separate clean checkout following the [quantity demo](../README.md#reproduce-the-quantity-bug). The main branch already contains the fixes. Check browser connectivity, the Git author, MongoDB and the [local allowance](http://127.0.0.1:4100/api/usage) before a live submission.
- Follow the marked screenshot and note through Waiting, Working and the final explanation. Show the corrected total after reload and confirm that two headphones remain. If showing undo, use it before creating another commit.
- Label the original [five live attempts](evidence/phase8/README.md) separately from the [later verification runs](evidence/phase10-5.json). Two later successes used recorded model replies. Only the original three successful live attempts support the 14.94-second average.
- Explain why two pricing failures can block each other. The first shipping proposal corrected the visible total but left a rounding error. Contrast can be verified separately because that repair leaves the cart calculation code unchanged.
- The current app already names failed tests. For future work, discuss adding more boundary cases and improving report retention. Keep the demonstration between three and five minutes, include the production prompts and disclose any sped-up waiting.
- Confirm paid-account spending limits separately. The app tracks attempts, not money. The CLI supplied no per-run price. Review all frames for private data and confirm the submission deadline against the original receipt.
