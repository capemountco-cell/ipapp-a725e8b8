/**
 * Real TSDR status-view fragments, captured live off `tsdr.uspto.gov`.
 *
 * The PROSECUTION HISTORY table only — the rest of that page is the mark's
 * own detail, which Bird already has from the index, and there is no reason to
 * carry a copy of it here.
 *
 * Two cases, chosen because they are the two shapes the reader meets:
 *
 * - **88867949** is the record this whole panel was built for. The applicant
 *   answered the first office action and it was the FINAL refusal that lapsed,
 *   which is precisely what a status code cannot say and what Bird was getting
 *   wrong.
 * - **75975473** is a registration that ran from 1996 to its cancellation, and
 *   thirty of its forty rows are changes of attorney address. It is the case
 *   that proves the milestone selection earns its place.
 *
 * Captured rather than written, for the reason § Test fixtures gives: an
 * invariant asserted over data authored to satisfy it proves nothing. Re-capture
 * from the live page when the shape changes; never hand-edit.
 */

/** Serial 88867949 — abandoned after a final refusal the applicant did not answer. */
export const TSDR_FINAL_REFUSAL = String.raw`Prosecution History"><a class="sectionLink" href="javascript:;" tabindex="8">Prosecution History</a></span>
		</h2>
		<div class="toggle_container hide">
			<div  class="sectionContainer">
				<table cellpadding="3" cellspacing="0" border="0" width="100%">
<tbody>
<tr>
<td class="subTitle date"><strong>Date</strong></td>
<td class="subTitle date"><strong>Description</strong></td>
<td class="subTitle"><strong>Proceeding Number</strong></td>
</tr>
<tr class="">
<td valign="top">
Aug. 30, 2021 </td>
<td valign="top">
ABANDONMENT NOTICE E-MAILED - FAILURE TO RESPOND
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Aug. 30, 2021 </td>
<td valign="top">
ABANDONMENT - FAILURE TO RESPOND OR LATE RESPONSE
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Feb. 16, 2021 </td>
<td valign="top">
NOTIFICATION OF FINAL REFUSAL EMAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Feb. 16, 2021 </td>
<td valign="top">
FINAL REFUSAL E-MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Feb. 16, 2021 </td>
<td valign="top">
FINAL REFUSAL WRITTEN
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Feb. 02, 2021 </td>
<td valign="top">
TEAS/EMAIL CORRESPONDENCE ENTERED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Feb. 02, 2021 </td>
<td valign="top">
CORRESPONDENCE RECEIVED IN LAW OFFICE
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Feb. 02, 2021 </td>
<td valign="top">
ASSIGNED TO LIE
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Oct. 26, 2020 </td>
<td valign="top">
TEAS RESPONSE TO OFFICE ACTION RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Oct. 20, 2020 </td>
<td valign="top">
ASSIGNED TO EXAMINER
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
May 05, 2020 </td>
<td valign="top">
NOTIFICATION OF NON-FINAL ACTION E-MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
May 05, 2020 </td>
<td valign="top">
NON-FINAL ACTION E-MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
May 05, 2020 </td>
<td valign="top">
NON-FINAL ACTION WRITTEN
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
May 05, 2020 </td>
<td valign="top">
ASSIGNED TO EXAMINER
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Apr. 21, 2020 </td>
<td valign="top">
NOTICE OF DESIGN SEARCH CODE E-MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Apr. 20, 2020 </td>
<td valign="top">
NEW APPLICATION OFFICE SUPPLIED DATA ENTERED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Apr. 14, 2020 </td>
<td valign="top">
NEW APPLICATION ENTERED
</td>
<td valign="top">
</td>
</tr>
</tbody>
</table>`;

/** Serial 75975473 — a long-lived registration, cancelled, buried in housekeeping rows. */
export const TSDR_LONG_REGISTRATION = String.raw`Prosecution History"><a class="sectionLink" href="javascript:;" tabindex="9">Prosecution History</a></span>
		</h2>
		<div class="toggle_container hide">
			<div  class="sectionContainer">
				<table cellpadding="3" cellspacing="0" border="0" width="100%">
<tbody>
<tr>
<td class="subTitle date"><strong>Date</strong></td>
<td class="subTitle date"><strong>Description</strong></td>
<td class="subTitle"><strong>Proceeding Number</strong></td>
</tr>
<tr class="">
<td valign="top">
May 08, 2020 </td>
<td valign="top">
CANCELLED SEC. 8 (10-YR)/EXPIRED SECTION 9
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Dec. 17, 2015 </td>
<td valign="top">
COURTESY REMINDER - SEC. 8 (10-YR)/SEC. 9 E-MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Apr. 28, 2015 </td>
<td valign="top">
ATTORNEY/DOM.REP.REVOKED AND/OR APPOINTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Apr. 28, 2015 </td>
<td valign="top">
TEAS REVOKE/APP/CHANGE ADDR OF ATTY/DOM REP RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Mar. 22, 2013 </td>
<td valign="top">
ATTORNEY/DOM.REP.REVOKED AND/OR APPOINTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Mar. 22, 2013 </td>
<td valign="top">
TEAS REVOKE/APP/CHANGE ADDR OF ATTY/DOM REP RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Oct. 17, 2011 </td>
<td valign="top">
ATTORNEY/DOM.REP.REVOKED AND/OR APPOINTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Oct. 17, 2011 </td>
<td valign="top">
TEAS REVOKE/APP/CHANGE ADDR OF ATTY/DOM REP RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Jun. 15, 2011 </td>
<td valign="top">
ATTORNEY/DOM.REP.REVOKED AND/OR APPOINTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Jun. 15, 2011 </td>
<td valign="top">
TEAS REVOKE/APP/CHANGE ADDR OF ATTY/DOM REP RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Mar. 15, 2011 </td>
<td valign="top">
ATTORNEY/DOM.REP.REVOKED AND/OR APPOINTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Mar. 15, 2011 </td>
<td valign="top">
TEAS REVOKE/APP/CHANGE ADDR OF ATTY/DOM REP RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Oct. 15, 2010 </td>
<td valign="top">
ATTORNEY/DOM.REP.REVOKED AND/OR APPOINTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Oct. 15, 2010 </td>
<td valign="top">
TEAS REVOKE/APP/CHANGE ADDR OF ATTY/DOM REP RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Jun. 24, 2009 </td>
<td valign="top">
ATTORNEY/DOM.REP.REVOKED AND/OR APPOINTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Jun. 24, 2009 </td>
<td valign="top">
TEAS REVOKE/APP/CHANGE ADDR OF ATTY/DOM REP RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Sep. 26, 2008 </td>
<td valign="top">
TEAS CHANGE OF CORRESPONDENCE RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Aug. 27, 2008 </td>
<td valign="top">
ATTORNEY/DOM.REP.REVOKED AND/OR APPOINTED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Aug. 27, 2008 </td>
<td valign="top">
TEAS REVOKE/APP/CHANGE ADDR OF ATTY/DOM REP RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Feb. 23, 2007 </td>
<td valign="top">
REGISTERED AND RENEWED (FIRST RENEWAL - 10 YRS)
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Feb. 23, 2007 </td>
<td valign="top">
REGISTERED - SEC. 8 (10-YR) ACCEPTED/SEC. 9 GRANTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Feb. 15, 2007 </td>
<td valign="top">
ASSIGNED TO PARALEGAL
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Dec. 15, 2006 </td>
<td valign="top">
REGISTERED - COMBINED SECTION 8 (10-YR) & SEC. 9 FILED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Dec. 15, 2006 </td>
<td valign="top">
TEAS SECTION 8 & 9 RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Sep. 14, 2006 </td>
<td valign="top">
CASE FILE IN TICRS
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Aug. 15, 2003 </td>
<td valign="top">
REGISTERED - SEC. 8 (6-YR) ACCEPTED & SEC. 15 ACK.
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
May 23, 2003 </td>
<td valign="top">
REGISTERED - SEC. 8 (6-YR) & SEC. 15 FILED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
May 23, 2003 </td>
<td valign="top">
TEAS SECTION 8 & 15 RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Dec. 17, 1996 </td>
<td valign="top">
REGISTERED-PRINCIPAL REGISTER
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Oct. 07, 1996 </td>
<td valign="top">
ALLOWED PRINCIPAL REGISTER - SOU ACCEPTED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Oct. 04, 1996 </td>
<td valign="top">
ASSIGNED TO EXAMINER
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Sep. 27, 1996 </td>
<td valign="top">
STATEMENT OF USE PROCESSING COMPLETE
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Sep. 27, 1996 </td>
<td valign="top">
SOU EXTENSION 2 GRANTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
May 23, 1996 </td>
<td valign="top">
USE AMENDMENT FILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
May 23, 1996 </td>
<td valign="top">
SOU EXTENSION 2 FILED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Sep. 27, 1996 </td>
<td valign="top">
DIVISIONAL PROCESSING COMPLETE
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Feb. 08, 1996 </td>
<td valign="top">
SOU EXTENSION 1 GRANTED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Nov. 21, 1995 </td>
<td valign="top">
SOU EXTENSION 1 FILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
May 23, 1995 </td>
<td valign="top">
NOA MAILED - SOU REQUIRED FROM APPLICANT
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Feb. 28, 1995 </td>
<td valign="top">
PUBLISHED FOR OPPOSITION
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Jan. 27, 1995 </td>
<td valign="top">
NOTICE OF PUBLICATION
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Oct. 21, 1994 </td>
<td valign="top">
APPROVED FOR PUB - PRINCIPAL REGISTER
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Aug. 17, 1994 </td>
<td valign="top">
CORRESPONDENCE RECEIVED IN LAW OFFICE
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Feb. 22, 1994 </td>
<td valign="top">
NON-FINAL ACTION MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Jan. 05, 1994 </td>
<td valign="top">
ASSIGNED TO EXAMINER
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Dec. 29, 1993 </td>
<td valign="top">
ASSIGNED TO EXAMINER
</td>
<td valign="top">
</td>
</tr>
</tbody>
</table>`;

/**
 * AN ACTION THAT WAS ANSWERED, AND THE FIELD THE DEADLINE TURNS ON.
 *
 * Serial 99648232, I FRUITZ — a live capture, taken 11 September 2026. The two
 * fixtures above are files that STALLED, which is what the panel was built for
 * and also why it had nothing to say about the ordinary case: an application
 * moving normally has an office action in the middle of it that nobody was
 * waiting on, and `unansweredAction` correctly returns nothing for one.
 *
 * It carries the Basis Information block as well as the history, because the
 * reply period turns on `Filed 66A` and on nothing else Bird holds — three
 * months for this one, six for a Madrid application issued the same day. The
 * capture is the contiguous slice of the page holding both, not two pasted
 * together.
 */
export const TSDR_ANSWERED_ACTION = String.raw`Basis Information (Case Level)"><a class="sectionLink" href="javascript:;" tabindex="7">Basis Information (Case Level)</a></span>
		</h2>
		<div class="toggle_container hide">
			<div  class="sectionContainer">
				<div class="double table">
<div class="row">
<div class="key">Filed Use:</div>
<div class="value">
No </div>
<div class="key">Currently Use:</div>
<div class="value">
No </div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Filed ITU:</div>
<div class="value">
Yes </div>
<div class="key">Currently ITU:</div>
<div class="value">
Yes </div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Filed 44D:</div>
<div class="value">
No </div>
<div class="key">Currently 44D:</div>
<div class="value">
No </div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Filed 44E:</div>
<div class="value">
No </div>
<div class="key">Currently 44E:</div>
<div class="value">
No </div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Filed 66A:</div>
<div class="value">
No </div>
<div class="key">Currently 66A:</div>
<div class="value">
No </div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Filed No Basis:</div>
<div class="value">
No </div>
<div class="key">Currently No Basis:</div>
<div class="value">
No </div>
</div>
</div>
			</div>
		</div>
	</div>
	<div class="expand_wrapper default_hide">
		<h2 class="expand_heading">
			<span data-sectionTitle="Current Owner(s) Information" length="633"><a class="sectionLink" href="javascript:;" tabindex="5">Current Owner(s) Information</a></span>
		</h2>
		<div class="toggle_container hide">
			<div id="relatedProp-section" class="sectionContainer">
				<div class="single table">
<div class="row">
<div class="key">Owner Name:</div>
<div class="value">
Nature Foods Co., Ltd.
</div>
</div>
</div>
<div class="single table">
<div class="row">
<div class="key">Owner Address:</div>
<div class="value">
<div>Road No. 8, Nhon Trach 1 Industrial Park</div>
<div>
Nhon Trach Commune, Dong Nai Province
VIET NAM
810000
</div>
</div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Legal Entity Type:</div>
<div class="value">
Limited Liability Company
</div>
<div class="key">State or Country Where Organized:</div>
<div class="value">
VIET NAM
</div>
</div>
</div>
			</div>
		</div>
	</div>
	<div class="expand_wrapper default_hide">
		<h2 class="expand_heading" >
			<span data-sectionTitle="Attorney/Correspondence Information"><a class="sectionLink" href="javascript:;" tabindex="8">Attorney/Correspondence Information</a></span>
		</h2>
		<div class="toggle_container hide">
			<div  class="sectionContainer">
				<div class="table">
<div class="caption">
Attorney of Record
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Attorney Name:</div>
<div class="value">Eunyoung Lee</div>
<div class="key">Docket Number:</div>
<div class="value">Ifruit29VnUs</div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Attorney Primary Email Address:</div>
<div class="value">
<a href="mailto:eunyoung.lee@monamilaw.com">eunyoung.lee@monamilaw.com</a>
</div>
<div class="key">Attorney Email Authorized:</div>
<div class="value">
Yes </div>
</div>
</div>
<div class="table">
<div class="caption">
Correspondent
</div>
</div>
<div class="single table">
<div class="row">
<div class="key">Correspondent Name/Address:</div>
<div class="value">
<div>Eunyoung Lee</div>
<div>MONAMI LAW GROUP PLLC</div>
<div>816A Ambrose Ln.</div>
<div>
MANASSAS PARK,
VIRGINIA
United States
20111
</div>
</div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Phone:</div>
<div class="value">1-(206) 697-1766</div>
<div class="empty key"></div>
<div class="value"></div>
</div>
</div>
<div class="double table">
<div class="row">
<div class="key">Correspondent e-mail:</div>
<div class="value">
<a href="mailto:eunyoung.lee@monamilaw.com">eunyoung.lee@monamilaw.com</a>
</div>
<div class="key">Correspondent e-mail Authorized:</div>
<div class="value">
Yes </div>
</div>
</div>
<div class="table">
<div class="caption">
Domestic Representative - Not Found
</div>
</div>
			</div>
		</div>
	</div>
	<div class="expand_wrapper default_hide">
		<h2 class="expand_heading" >
			<span data-sectionTitle="Prosecution History"><a class="sectionLink" href="javascript:;" tabindex="9">Prosecution History</a></span>
		</h2>
		<div class="toggle_container hide">
			<div  class="sectionContainer">
				<table cellpadding="3" cellspacing="0" border="0" width="100%">
<tbody>
<tr>
<td class="subTitle date"><strong>Date</strong></td>
<td class="subTitle date"><strong>Description</strong></td>
<td class="subTitle"><strong>Proceeding Number</strong></td>
</tr>
<tr class="">
<td valign="top">
Sep. 04, 2026 </td>
<td valign="top">
TEAS/EMAIL CORRESPONDENCE ENTERED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Sep. 03, 2026 </td>
<td valign="top">
CORRESPONDENCE RECEIVED IN LAW OFFICE
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Sep. 03, 2026 </td>
<td valign="top">
TEAS RESPONSE TO OFFICE ACTION RECEIVED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Jun. 17, 2026 </td>
<td valign="top">
NOTIFICATION OF NON-FINAL ACTION E-MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Jun. 17, 2026 </td>
<td valign="top">
NON-FINAL ACTION E-MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Jun. 17, 2026 </td>
<td valign="top">
NON-FINAL ACTION WRITTEN
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Jun. 11, 2026 </td>
<td valign="top">
ASSIGNED TO EXAMINER
</td>
<td valign="top">
92999
</td>
</tr>
<tr class="even">
<td valign="top">
Jun. 10, 2026 </td>
<td valign="top">
NOTICE OF DESIGN SEARCH CODE E-MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Jun. 10, 2026 </td>
<td valign="top">
NEW APPLICATION OFFICE SUPPLIED DATA ENTERED
</td>
<td valign="top">
</td>
</tr>
<tr class="even">
<td valign="top">
Feb. 11, 2026 </td>
<td valign="top">
APPLICATION FILING RECEIPT MAILED
</td>
<td valign="top">
</td>
</tr>
<tr class="">
<td valign="top">
Feb. 11, 2026 </td>
<td valign="top">
NEW APPLICATION ENTERED
</td>
<td valign="top">
</td>
</tr>
</tbody>
</table>`;
