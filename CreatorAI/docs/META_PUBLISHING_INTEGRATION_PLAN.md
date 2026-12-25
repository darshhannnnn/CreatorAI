# CreatorAI x SaySo: Meta Publishing Integration Plan

## Scope

This plan integrates only Facebook and Instagram publishing. SaySo continues to own connected accounts, Meta credentials, approval, scheduling, retrying and publishing. CreatorAI continues to own AI workflows, scripts and generated creative assets.

Out of scope: importing the SaySo dashboard, review rooms, task board, client management, analytics UI, database collections, or Meta tokens into CreatorAI.

## Current integration seam

The first publishing UI is a standalone CreatorAI page at `/meta-publish`. It is intentionally
separate from the older workflow canvas and does not embed or copy the SaySo dashboard. This makes
the real Facebook handoff testable without depending on unfinished script/video workflow features.

CreatorAI's `ScriptWorkflow` stores the creator-facing workflow ID, name, brief, nodes, edges and workflow state. SaySo's `ContentItem` stores a platform-neutral post, while each `Publication` is one target account and schedule. This is a compatible boundary: one CreatorAI export becomes one SaySo content item with one or more publications.

## Responsibilities

| Area | Owner |
| --- | --- |
| Workflow, script, hooks, captions, generated clips | CreatorAI |
| Client-to-account connection | SaySo |
| Meta OAuth and encrypted Page/Instagram access tokens | SaySo only |
| Approval, schedule, queue, retries and publishing | SaySo |
| Publish status and platform URL shown beside a workflow | CreatorAI, using SaySo's result |
| Public image/video delivery URL | Cloudinary before SaySo publishes media |

## Phase 1: Facebook text post only

The first deliverable is deliberately narrow:

1. The `/meta-publish` page is available to a signed-in CreatorAI user.
2. The creator enters the title and final caption explicitly. The integration never guesses an AI node output as the final caption.
3. The user selects a previously linked SaySo client and that client's active Facebook Page.
4. CreatorAI sends the draft to SaySo, where its normal approval rules place it in `pending_approval`.
5. SaySo's normal approval and worker flow publishes it to Facebook.

No Instagram, media, reel, carousel or dashboard migration is included in Phase 1.

## Required identity and client mapping

The apps currently have separate user and client records. The Phase 1 integration must not assume their MongoDB IDs match.

For the first local handoff, the apps identify the person by the same active email address in
both apps; MongoDB user and client IDs are never assumed to match. SaySo still verifies that
person has `posts.create` on the selected client before accepting a handoff. A durable explicit
account-link flow can replace this temporary bridge later, without moving tokens or trusting
CreatorAI-provided permissions.

## Proposed server-to-server contract

CreatorAI calls a new, private SaySo integration endpoint using a signed service request. It does not call the browser/session-only SaySo composer endpoint directly.

```http
POST /api/integrations/creatorai/publish-drafts
```

```json
{
  "idempotencyKey": "creatorai:stable-hash",
  "source": {
      "sourceType": "meta-publish-test",
      "workflowRevision": "scheduled-publish-time",
    "creatorAiUserId": "creatorai-user-id"
  },
  "saySoClientId": "sayso-client-id",
  "title": "Internal CreatorAI label",
  "body": "Final Facebook caption selected by the creator",
  "tags": [],
  "media": [],
  "publication": {
    "socialAccountId": "sayso-facebook-account-id",
    "platform": "facebook",
    "postType": "feed",
    "scheduledFor": "2026-10-04T12:00:00.000Z",
    "timezone": "Asia/Kolkata"
  }
}
```

SaySo returns its own durable identifiers. CreatorAI stores them with the workflow export record, never as replacement workflow IDs.

```json
{
  "contentId": "sayso-content-id",
  "publicationId": "sayso-publication-id",
  "status": "pending_approval",
  "platformUrl": null
}
```

The integration endpoint must validate that the mapped SaySo user has access to the selected client and target social account. It must never accept a raw Meta token, Page token, Facebook Page ID with no linked account, or arbitrary `createdBy` value from CreatorAI.

## Status contract (implemented for the standalone Facebook page)

CreatorAI needs one read-only status endpoint, keyed by its saved SaySo publication ID. The first version can poll on screen refresh; a signed SaySo-to-CreatorAI webhook can replace polling later.

Allowed display states:

```text
draft -> pending_approval -> approved -> queued -> publishing -> published
                                                \-> failed
```

`published` must include SaySo's `platformPostId`, `publishedAt` and `platformUrl` when Meta supplies it. `failed` must include a safe, human-readable reason; never expose tokens or raw provider responses.

## UI map

| CreatorAI place | Phase 1 change |
| --- | --- |
| `/meta-publish` | Standalone title, caption, SaySo client/Page selector, date/time, confirmation |
| Future CreatorAI publishing area | Phase 3: show a compact publication card and state badge after handoff |
| CreatorAI server API route | Validate CreatorAI session, proxy signed request to SaySo; browser never receives the service secret |

SaySo's existing Analytics/Connected Accounts and Approvals pages remain its administration surface during early testing.

## CreatorAI-only rollout

SaySo remains an internal publishing service. Its web dashboard is not part of the CreatorAI
product journey.

1. **Facebook foundation — done:** standalone CreatorAI compose page, signed handoff, SaySo
   approval, real Facebook publish, and status history.
2. **CreatorAI approvals — proven in the browser:** `/publishing/approvals` lists posts waiting on
   the internal approval gate and can approve them through a signed route. The internal service
   still verifies the person's real `posts.approve` permission and schedules the post; no browser
   opens the internal dashboard.
3. **Publishing Center — active:** `/publishing` now provides CreatorAI navigation between Posts
   (compose + history) and Approvals. The visible composer selects Facebook or Instagram, then
   shows only the active connected account for that platform. Existing posts can be rescheduled or
   cancelled here when the signed-in person holds the existing edit/calendar or delete permission.
   `/publishing/calendar` provides a month view of the signed-in creator's recent publishing
   history and current status; it is a CreatorAI view, not an embedded administration dashboard.
4. **Image posts — implementation ready:** the creator can select one image in CreatorAI. It is
   uploaded through CreatorAI's server into the selected client's protected media folder; no cloud
   credential reaches the browser. Facebook may be text-only or include an image. Instagram feed
   requires exactly one image, enforced in both applications. The real image publishing test is
   still required before this is called proven.
5. **Caption editing — implementation ready:** a CreatorAI user can edit a single post's caption
   without modifying any other destination that may share the underlying content item. When the
   existing client rule requires approval, an approved/queued caption edit moves the post back to
   CreatorAI's approval list and removes it from the queue first. This needs a browser acceptance
   test before it is called proven.
6. **Instagram:** professional-account image feed is the next live acceptance test. Video/reel and
   carousel rules remain later work; each target remains its own SaySo publication.
6. **Accounts:** CreatorAI screens for Meta connect/reconnect/disconnect, while SaySo retains OAuth
   state and encrypted tokens.

## Phase 1 acceptance test

1. In CreatorAI, open `/meta-publish` and enter a title and final caption.
2. Choose the linked SaySo client and the connected Facebook Page.
3. Submit once; repeat the request and verify only one SaySo publication exists.
4. SaySo shows `Needs approval`.
5. Approve and schedule it in SaySo.
6. Verify it appears on Facebook.
7. In Phase 3, CreatorAI displays the resulting `Published` status and Facebook URL.

## Do not start coding until these are confirmed

- CreatorAI is the final user-facing UI.
- SaySo remains the publishing engine and token owner.
- The first handoff is Facebook text only.
- The creator explicitly chooses the final caption.
- Existing SaySo client and Page connections are selected, not recreated.
