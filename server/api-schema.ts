import { createRoute, z } from '@hono/zod-openapi';
import type { Bootstrap, GroupDraft, OwnCard, Pool, PublicCard, SaveHead } from '../src/core/cloud-contract';
import { ACCOUNT_PATTERN, PASSWORD_MIN, PASSWORD_MAX, INVITE_BATCH_MAX, CAPTCHA_LENGTH, QQ_PATTERN } from '../src/core/account-contract';

const json=<T extends z.ZodType>(schema:T,description='Successful response')=>({description,content:{'application/json':{schema}}});
const body=<T extends z.ZodType>(schema:T)=>({required:true,content:{'application/json':{schema}}});
export const ErrorSchema=z.object({error:z.string()}).openapi('ApiError');
const errors={400:json(ErrorSchema,'Invalid credentials'),401:json(ErrorSchema,'Authentication required'),403:json(ErrorSchema,'Permission or origin denied'),
  404:json(ErrorSchema,'Resource not found'),409:json(ErrorSchema,'Revision or unique-account conflict'),413:json(ErrorSchema,'Payload too large'),
  422:json(ErrorSchema,'Validation failed'),429:json(ErrorSchema,'Request budget exhausted'),500:json(ErrorSchema,'Internal service error'),503:json(ErrorSchema,'Temporarily unavailable')};
const responses=<T extends z.ZodType>(schema:T)=>({200:json(schema),...errors});
const ok=z.object({ok:z.literal(true)}).openapi('Success');
const cookie:Record<string,string[]>[]=[{SessionCookie:[]}],admin:Record<string,string[]>[]=[{SessionCookie:[]},{AdminBearer:[]}];
const revision=z.number().int().nonnegative(),timeline=z.string().uuid(),mutationId=z.string().regex(/^[\w-]{16,80}$/);
const username=z.string().regex(new RegExp(`^${ACCOUNT_PATTERN}$`),'账号需为 3–32 位字母、数字或下划线').openapi({description:'Unique account name; case insensitive'});
const qqNumber=z.string().regex(new RegExp(`^${QQ_PATTERN}$`),'QQ 号需为 5–12 位有效数字').openapi({description:'Verified QQ account number (5–12 digits)'});
const password=z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);
const avatar=z.object({
  mode:z.enum(['custom','qq']),female:z.boolean().optional(),glasses:z.boolean().optional(),
  skin:z.string().optional(),hair:z.string().optional(),cloth:z.string().optional(),head:z.string().optional(),
  body:z.string().optional(),hat:z.string().optional(),item:z.string().optional(),scene:z.string().optional(),sky:z.number().int().optional(),
  pxGrid:z.array(z.string().regex(/^#[\da-f]{6}$/i).nullable()).length(676).nullable().optional(),
}).strict().openapi('PublicAvatar');
const draftFields={questionnaireVersion:z.literal(1),name:z.string().max(20),role:z.string().max(16),wish:z.string().max(48),birthday:z.string().max(20),mbti:z.string().max(4),
  answers:z.array(z.number().int().nullable()).length(20),avatar,consent:z.boolean()};
export const DraftSchema:z.ZodType<GroupDraft>=z.object(draftFields).strict().openapi('GroupDraft');
const attribute=z.object({name:z.string(),score:z.number(),rank:z.number(),scoreRank:z.number(),tier:z.number().int()});
export const CardSchema:z.ZodType<PublicCard>=z.object({
  id:z.number().int(),groupUid:z.number().int(),isGroup:z.literal(true),name:z.string(),role:z.string(),
  place:z.string(),nation:z.string(),region:z.string(),profile:z.string(),era:z.string(),birth:z.number(),month:z.number(),year:z.number(),
  age:z.number(),life:z.number().nullable(),remaining:z.number().nullable(),maxAge:z.number(),female:z.boolean().optional(),
  birthday:z.string(),mbti:z.string(),wish:z.string(),wishKind:z.string().optional(),wishId:z.number().optional(),
  attributes:z.array(attribute).length(6),tags:z.array(z.object({i:z.number().int(),rank:z.number(),tier:z.number().int(),early:z.boolean().optional()})),
  x:z.number().nullable(),score:z.number(),tier:z.number().int().min(0).max(4),art:z.string(),withdrawn:z.boolean().optional(),avatar,
}).strict().openapi('PublicGroupCard');
const save=z.object({keys:z.array(z.string().regex(/^\d{1,12}:\d{1,4}$/)).max(100_000)}).catchall(z.unknown()).openapi('GameSave',{
  description:'Versioned client-authoritative snapshot, limited to 2,000,000 UTF-8 bytes; raw answers and source QQ fields are forbidden.',
});
export const SaveHeadSchema:z.ZodType<SaveHead>=z.object({generation:z.string().uuid(),revision,schemaVersion:z.literal(1),payload:save.nullable(),unchanged:z.boolean().optional()}).openapi('SaveHead');
export const OwnSchema:z.ZodType<OwnCard>=z.object({id:z.string().uuid(),uid:z.number().int(),memberRevision:revision,draftRevision:revision,baseMemberRevision:revision,
  published:z.boolean(),source:DraftSchema.nullable(),draft:DraftSchema,card:CardSchema.nullable()}).openapi('OwnGroupCard');
export const PoolSchema:z.ZodType<Pool>=z.object({timeline,revision,cards:z.array(CardSchema)}).openapi('GroupPool');
export const BootstrapSchema:z.ZodType<Bootstrap>=z.object({timeline,cursor:z.string(),poolRevision:revision,
  user:z.object({id:z.string(),name:z.string(),username:z.string(),qq:z.string().nullable(),qqBoundAt:z.number().int().nullable(),qqAvatarUrl:z.string().nullable()}).nullable(),
  admin:z.boolean(),save:SaveHeadSchema.nullable()}).openapi('Bootstrap');
const saveWrite=z.object({timeline,generation:z.string().uuid().nullable(),expectedRevision:revision,schemaVersion:z.literal(1),mutationId,payload:save}).strict();
const saveReset=saveWrite.omit({payload:true});
const saveAck=z.object({generation:z.string().uuid(),revision,schemaVersion:z.literal(1),updatedAt:z.number().int()}).openapi('SaveAcknowledgement');
const draftPatch=z.object({timeline,expectedDraftRevision:revision,baseMemberRevision:revision,
  patch:z.object({...Object.fromEntries(Object.entries(draftFields).filter(([k])=>k!=='answers').map(([k,v])=>[k,v.optional()])),
    answerChanges:z.array(z.object({questionId:z.number().int().min(1).max(20),optionValue:z.number().int().nullable()}).strict()).max(20).optional(),
  }).strict(),
}).strict();
const draftVersion=z.object({timeline,expectedDraftRevision:revision,baseMemberRevision:revision}).strict();
const publication=z.object({timeline,expectedDraftRevision:revision,expectedMemberRevision:revision,mutationId}).strict();
const inviteSummary=z.object({id:z.number().int(),hint:z.string(),createdAt:z.number().int(),expiresAt:z.number().int(),usedAt:z.number().int().nullable(),revokedAt:z.number().int().nullable()}).openapi('InvitationSummary');
const invitePage=z.object({items:z.array(inviteSummary),nextCursor:z.number().int().nullable()}).openapi('InvitationPage');
const tokenSummary=z.object({id:z.string().uuid(),label:z.string(),prefix:z.string(),createdAt:z.number().int(),expiresAt:z.number().int(),revokedAt:z.number().int().nullable()}).openapi('AdminTokenSummary');
export const LeaderboardEntrySchema=z.object({
  rank:z.number().int().positive(),
  username:z.string(),
  cardName:z.string().nullable(),
  cardTier:z.number().int().min(0).max(4).nullable(),
  level:z.number().int().min(1),
  charge:z.number().int().min(0).max(9),
  cardsCount:z.number().int().nonnegative(),
  draws:z.number().int().nonnegative(),
  tierCounts:z.array(z.number().int().nonnegative()).length(5).nullable(),
  tierCountsExact:z.boolean(),
  urCount:z.number().int().nonnegative(),
  ssrCount:z.number().int().nonnegative(),
  odds:z.array(z.number().min(0).max(1)).length(5),
  trophiesCount:z.number().int().nonnegative(),
  packKindsCount:z.number().int().nonnegative(),
  hotMax:z.number().int().nonnegative(),
  dryMax:z.number().int().nonnegative(),
  avatarUrl:z.string().nullable(),
  isSelf:z.boolean(),
}).openapi('LeaderboardEntry');
export const LeaderboardSchema=z.object({
  totalUsers:z.number().int().nonnegative(),
  totalUr:z.number().int().nonnegative(),
  maxLevel:z.number().int().min(1),
  selfRank:z.number().int().positive().nullable(),
  updatedAt:z.number().int(),
  items:z.array(LeaderboardEntrySchema),
}).openapi('Leaderboard');
export const registration=z.object({username,password,passwordConfirmation:password,invitation:z.string().min(1).max(64),
  captchaId:z.string().uuid(),captchaAnswer:z.string().trim().length(CAPTCHA_LENGTH)}).strict().refine(v=>v.password===v.passwordConfirmation,{message:'两次输入的密码不一致',path:['passwordConfirmation']});

export const routes={
  schema:createRoute({method:'get',path:'/api/openapi.json',operationId:'readOpenApiDocument',tags:['Documentation'],security:[],
    responses:responses(z.object({openapi:z.string(),info:z.object({title:z.string(),version:z.string()}).passthrough(),paths:z.record(z.string(),z.unknown())}).passthrough())}),
  captcha:createRoute({method:'get',path:'/api/auth/captcha',operationId:'createCaptcha',tags:['Accounts'],security:[],
    responses:responses(z.object({id:z.string().uuid(),expiresAt:z.number().int(),imageUrl:z.string()}))}),
  captchaImage:createRoute({method:'get',path:'/api/auth/captcha/{id}/image',operationId:'readCaptchaImage',tags:['Accounts'],security:[],
    request:{params:z.object({id:z.string().uuid()})},responses:{200:{description:'Raster CAPTCHA; answer is not included',content:{'image/png':{schema:z.string().openapi({format:'binary'})}}},...errors}}),
  register:createRoute({method:'post',path:'/api/auth/register',operationId:'registerAccount',tags:['Accounts'],security:[{CaptchaBinding:[]}],
    request:{body:body(registration)},responses:{201:json(z.object({username:z.string()})),...errors}}),
  login:createRoute({method:'post',path:'/api/auth/login',operationId:'loginAccount',tags:['Accounts'],security:[],
    request:{body:body(z.object({username,password}).strict())},responses:responses(ok)}),
  logout:createRoute({method:'post',path:'/api/auth/logout',operationId:'logoutAccount',tags:['Accounts'],security:[{},...cookie],
    description:'Idempotent logout; clears the current session cookie if present.',
    request:{body:body(z.object({}).strict())},responses:responses(ok)}),
  bootstrap:createRoute({method:'get',path:'/api/bootstrap',operationId:'readBootstrap',tags:['Synchronization'],security:[{},...cookie],
    request:{query:z.object({knownTimeline:timeline.optional(),knownGeneration:z.string().uuid().optional(),knownRevision:z.coerce.number().int().nonnegative().optional()})},
    responses:responses(BootstrapSchema)}),
  pool:createRoute({method:'get',path:'/api/group-pool',operationId:'readGroupPool',tags:['Group cards'],security:[],
    request:{headers:z.object({'if-none-match':z.string().optional()})},responses:{...responses(PoolSchema),304:{description:'Catalog unchanged'}}}),
  saveRead:createRoute({method:'get',path:'/api/save',operationId:'readSave',tags:['Saves'],security:cookie,responses:responses(SaveHeadSchema.nullable())}),
  saveWrite:createRoute({method:'put',path:'/api/save',operationId:'writeSave',tags:['Saves'],security:cookie,request:{body:body(saveWrite)},responses:responses(saveAck)}),
  saveReset:createRoute({method:'post',path:'/api/save/reset',operationId:'resetSave',tags:['Saves'],security:cookie,request:{body:body(saveReset)},responses:responses(saveAck)}),
  ownRead:createRoute({method:'get',path:'/api/me/group-card',operationId:'readOwnGroupCard',tags:['Group cards'],security:cookie,responses:responses(OwnSchema.nullable())}),
  draftWrite:createRoute({method:'patch',path:'/api/me/group-card/draft',operationId:'writeOwnDraft',tags:['Group cards'],security:cookie,request:{body:body(draftPatch)},responses:responses(OwnSchema)}),
  draftDiscard:createRoute({method:'delete',path:'/api/me/group-card/draft',operationId:'discardOwnDraft',tags:['Group cards'],security:cookie,request:{body:body(draftVersion)},responses:responses(OwnSchema)}),
  preview:createRoute({method:'post',path:'/api/me/group-card/preview',operationId:'previewOwnCard',tags:['Group cards'],security:cookie,
    request:{body:body(z.object({timeline,expectedDraftRevision:revision}).strict())},responses:responses(z.object({card:CardSchema,poolRevision:revision}))}),
  publish:createRoute({method:'post',path:'/api/me/group-card/publish',operationId:'publishOwnCard',tags:['Group cards'],security:cookie,request:{body:body(publication)},responses:responses(OwnSchema)}),
  withdraw:createRoute({method:'post',path:'/api/me/group-card/withdraw',operationId:'withdrawOwnCard',tags:['Group cards'],security:cookie,request:{body:body(publication)},responses:responses(OwnSchema)}),
  accountDelete:createRoute({method:'post',path:'/api/account/delete',operationId:'deleteOwnAccount',tags:['Accounts'],security:cookie,
    request:{body:body(z.object({timeline,confirmation:z.literal('DELETE')}).strict())},responses:responses(ok)}),
  events:createRoute({method:'get',path:'/api/events',operationId:'streamChanges',tags:['Synchronization'],security:[{},...cookie],
    description:'At-least-once SSE invalidations: heartbeat, pool.changed, save.changed, group-card.private.changed, account.changed, resync, auth.expired. Private events require a current session.',
    request:{query:z.object({since:z.string().max(100).optional()}),headers:z.object({'last-event-id':z.string().max(100).optional()})},
    responses:{200:{description:'Event IDs contain timeline:sequence; events are invalidations, not business payloads',content:{'text/event-stream':{schema:z.string()}}},...errors}}),
  qqBindCodeCreate:createRoute({method:'post',path:'/api/me/qq-bind-code',operationId:'createQqBindCode',tags:['Accounts'],security:cookie,
    description:'Issues a 5-minute single-use credential for verified QQ group binding; replaces any prior unused code.',
    request:{body:body(z.object({}).strict())},responses:{201:json(z.object({code:z.string(),expiresAt:z.number().int()})),...errors}}),
  qqUnbind:createRoute({method:'delete',path:'/api/me/qq-binding',operationId:'unbindOwnQq',tags:['Accounts'],security:cookie,
    description:'Removes the authenticated account QQ binding.',
    request:{body:body(z.object({}).strict())},responses:responses(ok)}),
  qqAvatar:createRoute({method:'get',path:'/api/me/qq-avatar',operationId:'readOwnQqAvatar',tags:['Accounts'],security:cookie,
    description:'Same-origin proxy for the authenticated user verified QQ avatar image.',
    responses:{200:{description:'QQ avatar image',content:{'image/jpeg':{schema:z.string().openapi({format:'binary'})},'image/png':{schema:z.string().openapi({format:'binary'})}}},...errors}}),
  leaderboard:createRoute({method:'get',path:'/api/leaderboard',operationId:'readLeaderboard',tags:['Leaderboard'],security:cookie,
    description:'Level leaderboard across all registered non-guest accounts, sorted by level, charge progress, collected cards, and draws.',
    responses:responses(LeaderboardSchema)}),
  leaderboardAvatar:createRoute({method:'get',path:'/api/leaderboard/avatar/{username}',operationId:'readLeaderboardAvatar',tags:['Leaderboard'],security:cookie,
    description:'Same-origin cached proxy for a registered player bound QQ avatar without exposing raw QQ identifiers.',
    request:{params:z.object({username})},
    responses:{200:{description:'Player avatar image',content:{'image/jpeg':{schema:z.string().openapi({format:'binary'})},'image/png':{schema:z.string().openapi({format:'binary'})}}},...errors}}),
  qqBindVerify:createRoute({method:'post',path:'/api/admin/qq-bindings/verify',operationId:'verifyQqBinding',tags:['Administration'],security:admin,
    description:'Verifies a user-issued single-use binding credential from the QQ group bot and binds the verified QQ number to that account.',
    request:{body:body(z.object({username,code:z.string().trim().min(6).max(32),qq:qqNumber}).strict())},
    responses:responses(z.object({ok:z.literal(true),username:z.string(),qq:z.string(),boundAt:z.number().int()}))}),
  qqBindLookup:createRoute({method:'get',path:'/api/admin/qq-bindings/{qq}',operationId:'lookupQqBinding',tags:['Administration'],security:admin,
    description:'Resolves a verified QQ number to its bound account for group bot integrations.',
    request:{params:z.object({qq:qqNumber})},
    responses:responses(z.object({username:z.string(),qq:z.string(),boundAt:z.number().int()}))}),
  botDrawGroup:createRoute({method:'post',path:'/api/admin/bot/draw-group',operationId:'botDrawGroupCards',tags:['Administration'],security:admin,
    description:'Draws free daily group cards for a QQ-bound account, syncs newly collected cards to their web binder via SSE without consuming web pack stock, and returns rendered card metadata.',
    request:{body:body(z.object({qq:qqNumber,count:z.number().int().min(1).max(30).default(1),dailyLimit:z.number().int().min(1).max(30).default(3),drawAll:z.boolean().optional()}).strict())},
    responses:responses(z.object({
      status:z.enum(['ok','empty_pool','quota_exhausted','quota_exceeded']),
      username:z.string(),dayKey:z.string(),dailyLimit:z.number().int(),usedToday:z.number().int(),remaining:z.number().int(),
      poolSize:z.number().int(),saveRevision:z.number().int().nullable(),
      drawn:z.array(z.object({
        card:CardSchema,isNew:z.boolean(),
        tagsResolved:z.array(z.object({name:z.string(),tier:z.number().int()})),
      })),
    }))}),
  inviteList:createRoute({method:'get',path:'/api/admin/invitations',operationId:'listInvitations',tags:['Administration'],security:admin,
    request:{query:z.object({before:z.coerce.number().int().positive().optional()})},responses:responses(invitePage)}),
  inviteIssue:createRoute({method:'post',path:'/api/admin/invitations',operationId:'createInvitations',tags:['Administration'],security:admin,
    request:{body:body(z.object({count:z.number().int().min(1).max(INVITE_BATCH_MAX),expiresInDays:z.number().int().min(1).max(30)}).strict())},
    responses:{201:json(z.object({codes:z.array(z.string()),expiresAt:z.number().int()})),...errors}}),
  inviteRevoke:createRoute({method:'delete',path:'/api/admin/invitations/{id}',operationId:'revokeInvitation',tags:['Administration'],security:admin,
    request:{params:z.object({id:z.coerce.number().int().positive()}),body:body(z.object({}).strict())},responses:responses(ok)}),
  tokenList:createRoute({method:'get',path:'/api/admin/tokens',operationId:'listAdminTokens',tags:['Administration'],security:cookie,responses:responses(z.object({items:z.array(tokenSummary)}))}),
  tokenIssue:createRoute({method:'post',path:'/api/admin/tokens',operationId:'createAdminToken',tags:['Administration'],security:cookie,
    request:{body:body(z.object({label:z.string().trim().min(1).max(40),expiresInDays:z.number().int().min(1).max(90)}).strict())},
    responses:{201:json(z.object({id:z.string().uuid(),token:z.string(),expiresAt:z.number().int()})),...errors}}),
  tokenRevoke:createRoute({method:'delete',path:'/api/admin/tokens/{id}',operationId:'revokeAdminToken',tags:['Administration'],security:cookie,
    request:{params:z.object({id:z.string().uuid()}),body:body(z.object({}).strict())},responses:responses(ok)}),
};
