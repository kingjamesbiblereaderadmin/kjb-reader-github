// The printed title page of each testament, read out word for word when
// listening starts on it: the Authorised Version's own title page before
// Genesis, and the New Testament's before Matthew.
//
// The words are the ones on the page in src/components/bible/TitlePage.jsx, and
// the reader carries the same two lines in src/lib/titlePageText.js. The takes
// are filed as notes ("GEN:0:title", "MAT:0:title"), so the audio index, the
// native bundles and the player already know how to serve them.
export const TITLE_PAGE_TEXT: Record<string, string> = {
  GEN: "THE HOLY BIBLE. CONTAINING THE OLD AND NEW TESTAMENTS. TRANSLATED OUT OF THE ORIGINAL TONGUES: AND WITH THE FORMER TRANSLATIONS DILIGENTLY COMPARED AND REVISED, BY HIS MAJESTY'S SPECIAL COMMAND. APPOINTED TO BE READ IN CHURCHES. AUTHORISED KING JAMES BIBLE",
  MAT: "THE NEW TESTAMENT OF OUR LORD AND SAVIOUR JESUS CHRIST. TRANSLATED OUT OF THE ORIGINAL GREEK: AND WITH THE FORMER TRANSLATIONS DILIGENTLY COMPARED AND REVISED, BY HIS MAJESTY'S SPECIAL COMMAND. APPOINTED TO BE READ IN CHURCHES",
};