import type { Dictionary } from './en.ts';

/**
 * Nigerian Pidgin (pcm) Dictionary
 * NOTE: Strings marked with `/* REVIEW_PCM *\/` are flagged for native-speaker review
 * to keep tone natural, grounded, and street-authentic (zero stiff textbook translations).
 */
export const pcm: Dictionary = {
  brand: {
    name: 'No Go Area X',
    tagline: 'Say no to poor salary and working environment.', /* REVIEW_PCM */
    mission: 'Allow people know work environment we no dey safe', /* REVIEW_PCM */
    streetSignLabel: 'PUBLIC WORKPLACE NOTICE BOARD', /* REVIEW_PCM */
  },
  nav: {
    feed: 'Notice Board', /* REVIEW_PCM */
    post: 'Drop Your Story', /* REVIEW_PCM */
    terms: 'Rules', /* REVIEW_PCM */
    takedown: 'Comot Post', /* REVIEW_PCM */
    admin: 'Admin',
    switchLang: 'English',
    darkMode: 'Dark',
    lightMode: 'Paper',
    back: 'Go Back', /* REVIEW_PCM */
    installApp: 'Install App',
  },
  legal: {
    persistentNotice:
      'Na personal experience anonymous people share be dis, no be confirmed fact. No Go Area X no dey back am.', /* REVIEW_PCM */
    termsTitle: 'House Rules & Terms', /* REVIEW_PCM */
    takedownTitle: 'Ask Make We Check Or Comot Post', /* REVIEW_PCM */
    takedownIntro:
      'If any post call person real name, drop phone number, or talk wetin no true, fill dis form make moderators check am.', /* REVIEW_PCM */
    takedownPostRef: 'Post ID or Workplace Name (optional)', /* REVIEW_PCM */
    takedownName: 'Your Name or Company', /* REVIEW_PCM */
    takedownEmail: 'Email Wey We Fit Reach You', /* REVIEW_PCM */
    takedownReason: 'Explain well why you want make we check or comot dis post', /* REVIEW_PCM */
    takedownSubmit: 'Send Takedown Request', /* REVIEW_PCM */
    takedownSuccess: 'We don receive your request. Moderators go look am.', /* REVIEW_PCM */
  },
  landing: {
    kicker: 'Anonymous Naija Workers Notice Board', /* REVIEW_PCM */
    headline: 'SAY NO TO POOR SALARY AND WORKING ENVIRONMENT.', /* REVIEW_PCM */
    subcopy:
      'No account. No real name. Na your story, make e dey heard. Tell Naija people wetin dey sup inside office, warehouse, hospital, or site.', /* REVIEW_PCM */
    primaryCta: 'Enter Notice Board', /* REVIEW_PCM */
    secondaryCta: 'Talk Your Own Story', /* REVIEW_PCM */
    statStates: '36 States + FCT',
    statAnon: 'No Account At All', /* REVIEW_PCM */
    statVoice: 'Disguised Voice Note', /* REVIEW_PCM */
    heroAlt: 'Person wey fold hand stand gidigba against bad salary and unsafe work', /* REVIEW_PCM */
  },
  languageGate: {
    question: 'Do you want this page in Pidgin?',
    subcopy: 'Choose how you wan read and hear No Go Area X. You fit change am anytime.', /* REVIEW_PCM */
    pidginBtn: 'Pidgin',
    englishBtn: 'English',
    audioCaptionLabel: 'Voice Notice', /* REVIEW_PCM */
    replay: 'Play Am Again', /* REVIEW_PCM */
    mute: 'Mute',
    unmute: 'Unmute',
    continueBtn: 'Carry Go', /* REVIEW_PCM */
    audioHint: 'Press Pidgin or English up there to hear the welcome voice.', /* REVIEW_PCM */
  },
  nicknameGate: {
    title: 'Pick Anonymous Nickname', /* REVIEW_PCM */
    disclaimer: 'Abeg, no use your real name. Stay anonymous.', /* REVIEW_PCM */
    helper: '3 to 20 letters. No put full name, phone number, or title like Mr or Chief.', /* REVIEW_PCM */
    placeholder: 'e.g. OjuelegbaEye24', /* REVIEW_PCM */
    suggestBtn: 'Give Me Safe Nickname', /* REVIEW_PCM */
    continueBtn: 'Save Nickname & Enter', /* REVIEW_PCM */
    skipToFeed: 'Check Notice Board First', /* REVIEW_PCM */
    currentNickname: 'You dey post as', /* REVIEW_PCM */
    changeNickname: 'Change', /* REVIEW_PCM */
    errors: {
      too_short: 'Nickname suppose reach at least 3 letters.', /* REVIEW_PCM */
      too_long: 'Nickname no fit pass 20 letters.', /* REVIEW_PCM */
      invalid_chars: 'Use only letters, numbers, dash, or underscore.', /* REVIEW_PCM */
      real_name_pattern: 'Dis one be like real name. Abeg change am make nobody sabi you.', /* REVIEW_PCM */
      profanity: 'Abeg comot swear word for your nickname.', /* REVIEW_PCM */
      contact_info: 'No put phone number or email inside nickname.', /* REVIEW_PCM */
    },
  },
  salary: {
    paid: 'DEM PAY', /* REVIEW_PCM */
    not_paid: 'NO PAY', /* REVIEW_PCM */
    paid_late: 'LATE PAY', /* REVIEW_PCM */
    paid_less: 'HALF PAY', /* REVIEW_PCM */
    paidDesc: 'Dem pay salary as agreed (but work place no safe)', /* REVIEW_PCM */
    notPaidDesc: 'Dem no pay you at all or dem dey owe you', /* REVIEW_PCM */
    paidLateDesc: 'Salary dey come weeks or months late', /* REVIEW_PCM */
    paidLessDesc: 'Dem cut money or pay less than wetin una agree', /* REVIEW_PCM */
    perMonth: '/ month',
  },
  wizard: {
    title: 'Pin Your Workplace Story', /* REVIEW_PCM */
    stepOf: 'Step {step} of 3',
    draftSaved: 'We don save your draft for dis phone', /* REVIEW_PCM */
    clearDraft: 'Clear draft',
    step1Title: '1. Where You Work?', /* REVIEW_PCM */
    step2Title: '2. Dem Pay You Well?', /* REVIEW_PCM */
    step3Title: '3. Yarn Your Story', /* REVIEW_PCM */
    companyLabel: 'Company or Workplace Name (Optional)', /* REVIEW_PCM */
    companyPlaceholder: 'e.g. FastTrack Logistics Yard',
    locationLabel: 'Address or Bus Stop / Landmark (Must Fill)', /* REVIEW_PCM */
    locationPlaceholder: 'e.g. Oba Akran Avenue, near Guinness bus stop',
    stateLabel: 'State (Must Pick)', /* REVIEW_PCM */
    statePlaceholder: 'Pick State', /* REVIEW_PCM */
    lgaLabel: 'Local Government Area (Must Pick)', /* REVIEW_PCM */
    lgaPlaceholder: 'Pick LGA', /* REVIEW_PCM */
    selectStateFirst: 'Pick State first', /* REVIEW_PCM */
    roleLabel: 'Wetin Be Your Work Role? (Must Fill)', /* REVIEW_PCM */
    rolePlaceholder: 'e.g. Dispatch Rider, Receptionist, Nurse',
    salaryStatusLabel: 'Dem No Pay You? Pick Pay Status', /* REVIEW_PCM */
    salaryAmountLabel: 'Monthly Salary Amount in ₦ (Optional)', /* REVIEW_PCM */
    salaryAmountPlaceholder: 'e.g. 90000',
    modeText: 'Type Story', /* REVIEW_PCM */
    modeVoice: 'Record Voice Note', /* REVIEW_PCM */
    storyTextLabel: 'Wetin happen? (50 to 2,000 letters)', /* REVIEW_PCM */
    storyTextPlaceholder:
      'Explain how the work place dey, safety wahala, or salary matter. Abeg no call person real name or drop phone number.', /* REVIEW_PCM */
    charCount: '{count} / 2000 letters', /* REVIEW_PCM */
    minCharsWarning: 'Type reach 50 letters make other workers understand wetin really sup.', /* REVIEW_PCM */
    photoLabel: 'Optional Photo Proof (Max 5MB)', /* REVIEW_PCM */
    photoPrivacyNote: 'We go shrink am for your phone and wipe GPS location & camera EXIF before upload.', /* REVIEW_PCM */
    choosePhoto: 'Add Photo', /* REVIEW_PCM */
    removePhoto: 'Comot Photo', /* REVIEW_PCM */
    photoProcessing: 'Dey wipe EXIF & shrink photo...', /* REVIEW_PCM */
    consentLabel:
      'Na my own true experience I dey share. I no dey call person real name or accuse anybody without proof.', /* REVIEW_PCM */
    nextBtn: 'Next Step', /* REVIEW_PCM */
    prevBtn: 'Go Back', /* REVIEW_PCM */
    publishBtn: 'Pin Am For Board', /* REVIEW_PCM */
    publishingBtn: 'Dey Pin Notice...', /* REVIEW_PCM */
    voice: {
      disclaimer: 'We purposefully change your voice so e fit no clear well. Na to protect you.', /* REVIEW_PCM */
      startBtn: 'Start Recording (Max 2:00)', /* REVIEW_PCM */
      stopBtn: 'Stop & Change Voice', /* REVIEW_PCM */
      processing: 'Dey disguise your voice inside your phone...', /* REVIEW_PCM */
      previewTitle: 'Hear Your Disguised Voice Before You Post', /* REVIEW_PCM */
      reRecordBtn: 'Delete & Record Again', /* REVIEW_PCM */
      hardStopNotice: 'Time reach 2:00 — e stop by itself and disguise your voice.', /* REVIEW_PCM */
      micDenied: 'Browser block microphone. Allow mic or switch go Type Story.', /* REVIEW_PCM */
      notSupported: 'Dis browser no support voice recording. Abeg switch go Type Story.', /* REVIEW_PCM */
    },
  },
  feed: {
    title: 'Public Notice Board',
    subtitle: 'True warnings from Naija workers. Thumbs up dey push urgent post go top.', /* REVIEW_PCM */
    tabTrending: 'Trending',
    tabLatest: 'Latest',
    filterToggle: 'Filter',
    allStates: 'All States',
    allLgas: 'All LGAs',
    allPay: 'All Pay Status', /* REVIEW_PCM */
    resetFilters: 'Clear Filter', /* REVIEW_PCM */
    pinNewCta: 'Pin Warning', /* REVIEW_PCM */
    emptyTitle: 'No notice dey for dis filter yet', /* REVIEW_PCM */
    emptyBody: 'Try another state or pay status, or be the first person to warn people about dis area.', /* REVIEW_PCM */
    loadMore: 'Load More Notices', /* REVIEW_PCM */
    loadingMore: 'Dey load more...', /* REVIEW_PCM */
    endOfBoard: 'You don reach the end of the board.', /* REVIEW_PCM */
    voiceNoteTag: 'Disguised Voice Note', /* REVIEW_PCM */
    openPost: 'Read Full Story', /* REVIEW_PCM */
    workedHerePrompt: 'You don work here before? Talk your own.', /* REVIEW_PCM */
    workedHereSub: 'Drop your own anonymous yarn make people know if na their normal habit.', /* REVIEW_PCM */
    commentPlaceholder: 'Yarn wetin you see for here (5 to 800 letters, no real name)...', /* REVIEW_PCM */
    postCommentBtn: 'Drop Anonymous Comment', /* REVIEW_PCM */
    needNicknameForComment: 'Abeg set anonymous nickname first before you comment.', /* REVIEW_PCM */
    commentsHeading: 'Workers Comments', /* REVIEW_PCM */
    noCommentsYet: 'Nobody don comment yet. You don work here before?', /* REVIEW_PCM */
    deleteOwn: 'Delete My Own', /* REVIEW_PCM */
    editPost: 'Edit Your Story', /* REVIEW_PCM */
    editWindowLeft: 'Edit ({time} remain)', /* REVIEW_PCM */
    editExpiredNote: '3-hour edit time don pass. Na only admin fit comot post—use Comot Post to request removal.', /* REVIEW_PCM */
    editedTag: 'Edited', /* REVIEW_PCM */
    saveEditBtn: 'Save Update', /* REVIEW_PCM */
    cancelEditBtn: 'Cancel',
    editSuccessMsg: 'We don update your notice.', /* REVIEW_PCM */
    shareCopied: 'We don copy link.', /* REVIEW_PCM */
    offlineBanner: 'No network right now. You fit read saved posts, but you need data to post.', /* REVIEW_PCM */
  },
  report: {
    button: 'Report',
    modalTitle: 'Report Dis Notice', /* REVIEW_PCM */
    commentModalTitle: 'Report Dis Comment', /* REVIEW_PCM */
    reasonLabel: 'Why you dey report am?', /* REVIEW_PCM */
    reasons: {
      personal_info: 'E drop person real name, phone number, or house address', /* REVIEW_PCM */
      defamation: 'E dey attack person directly without proof', /* REVIEW_PCM */
      hate_or_abuse: 'Hate talk, threat, or bad abuse', /* REVIEW_PCM */
      spam: 'Spam or advert wey no concern workplace', /* REVIEW_PCM */
      false_report: 'Clear lie or duplicate post', /* REVIEW_PCM */
      other: 'Another safety wahala', /* REVIEW_PCM */
    },
    detailsPlaceholder: 'Add small info for moderators (optional)...', /* REVIEW_PCM */
    submitBtn: 'Send Report', /* REVIEW_PCM */
    cancelBtn: 'Cancel',
    successMsg: 'We don collect your report. Once post reach 5 reports, e go hide automatically.', /* REVIEW_PCM */
    autoHiddenMsg: 'Dis post don reach 5 reports so e don hide make moderators check am.', /* REVIEW_PCM */
  },
  admin: {
    title: 'Admin Review & Stats Desk',
    subtitle: 'Check visitors, total user posts, flagged posts, and comot post requests.', /* REVIEW_PCM */
    emailLabel: 'Moderator Email',
    passwordLabel: 'Password',
    signInBtn: 'Enter Admin Desk', /* REVIEW_PCM */
    signOutBtn: 'Sign Out',
    overviewTab: 'Stats & Visitors',
    postsTab: 'All & Flagged Posts',
    takedownsTab: 'Comot Post Requests', /* REVIEW_PCM */
    restoreBtn: 'Put Am Back Live', /* REVIEW_PCM */
    hideBtn: 'Hide Post',
    commotBtn: 'Comot Post Forever', /* REVIEW_PCM */
    commotAndResolveBtn: 'Comot Post & Resolve', /* REVIEW_PCM */
    hideAndResolveBtn: 'Hide Post & Resolve', /* REVIEW_PCM */
    resolveBtn: 'Mark Resolved',
    noTakedowns: 'No comot post request dey yet.', /* REVIEW_PCM */
    previewNote: 'Preview Mode: Set VITE_SUPABASE_URL & admin JWT role for production.', /* REVIEW_PCM */
  },
};
