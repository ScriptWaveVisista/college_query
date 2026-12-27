/* Made-up colleges and students, shown only until the Google Sheet is connected. */
window.SW_SAMPLE = function () {
  'use strict';
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var day = function (n) { var d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var R = ['01 Home town', '02 North highway', '03 River road', '04 East junction'];
  var rows = [
    ['1 Start here', 'Sample Town Degree College', 'Hometown', 1, 0, 'Degree', 'Demo done', 'Principal\'s office', 'Collect payments', day(0), 180, day(-4), 64, day(-4)],
    ['1 Start here', 'Example Engineering College', 'Northfield', 41, 1, 'Engineering', 'Demo agreed', 'Placement officer', 'Demo', day(3), 300, day(3), '', day(-2)],
    ['1 Start here', 'Greenhill Institute of Technology', 'Northfield', 43, 1, 'Engineering', 'Met', 'Training coordinator', 'Call', day(-1), 150, '', '', day(-6)],
    ['1 Start here', 'Lakeside College of Engineering', 'Upper Northfield', 53, 1, 'Engineering', 'Called', 'Placement cell', 'Visit', day(2), '', '', '', day(-1)],
    ['1 Start here', 'Sunrise Engineering College for Women', 'Upper Northfield', 57, 1, 'Engineering', 'Visit booked', 'Principal\'s office', 'Visit', day(2), '', '', '', day(-1)],
    ['2 Next', 'Riverbank Degree College', 'Riverbank', 39, 2, 'Degree', 'Not contacted', 'College office', '', '', '', '', '', ''],
    ['2 Next', 'Hillview Polytechnic', 'Riverbank', 56, 2, 'Polytechnic', 'Not contacted', '', '', '', '', '', '', ''],
    ['2 Next', 'Banyan Arts and Science College', 'Old Bridge', 71, 2, 'Degree', 'Not interested', 'Principal\'s office', '', '', '', '', '', day(-9)],
    ['1 Start here', 'Junction Institute of Technology', 'East Junction', 49, 3, 'Engineering', 'Passes sold', 'Placement officer', '', '', 260, day(-12), 118, day(-5)],
    ['2 Next', 'Lotus Degree and PG College', 'East Junction', 44, 3, 'Degree', 'Called', 'Vice-principal', 'Send details', day(1), '', '', '', day(-1)],
    ['3 Later', 'Palm Grove Degree College', 'Far Junction', 78, 3, 'Degree', 'Not contacted', 'College office', '', '', '', '', '', ''],
    ['Likely closed', 'Old Mill Degree College', 'Riverbank', 71, 2, 'Degree', 'Not contacted', '', '', '', '', '', '', '']
  ];
  var letters = 'abcdefghjkmn';
  var colleges = rows.map(function (r, i) {
    return { 'ID': 'C' + String(i + 1).padStart(3, '0'), 'Sign-up code': 'sample' + letters[i], 'Priority': r[0], 'College': r[1], 'Town': r[2], 'Distance km': r[3], 'Route': R[r[4]],
      'Type': r[5], 'State': 'Andhra Pradesh', 'Status': r[6], 'Contact person': r[7], 'Phone': r[7] ? '00000 000' + pad(i + 1) : '', 'Email': r[7] ? 'office' + (i + 1) + '@example.com' : '',
      'Other contacts': '', 'Contact source': r[7] ? 'Sample' : '', 'Contact page': '', 'Map link': '', 'LinkedIn link': '', 'Listing check': r[0] === 'Likely closed' ? 'Shown as closed on the map: call before visiting' : 'Sample college',
      'Next step': r[8], 'Next date': r[9], 'Students promised': r[10], 'Demo date': r[11], 'Passes sold': r[12], 'Notes': '', 'Last contacted': r[13], 'Updated at': '' };
  });
  var updates = [
    ['C001', 'Visit', 'Demo went well. 64 students paid on the day, more said they will pay this week.', -4, 'Demo done'],
    ['C002', 'Visit', 'Principal agreed to a free demo in the main hall. Needs a projector.', -2, 'Demo agreed'],
    ['C003', 'Visit', 'Met the training coordinator. Will confirm the date after exams.', -6, 'Met'],
    ['C004', 'Call', 'Placement cell asked me to come in person.', -1, 'Called'],
    ['C010', 'Call', 'Asked for a one-page summary before meeting.', -1, 'Called']
  ].map(function (u, i) { return { 'Ref': 'sample-' + i, 'Time': day(u[3]) + 'T11:' + pad(10 + i) + ':00', 'College ID': u[0], 'College': '', 'Kind': u[1], 'Note': u[2], 'Status after': u[4], 'Next step': '', 'Next date': '' }; });
  var students = [['Sample Student One', 'C001', 'Coding Pass', 'Paid', 'B.Sc', '2nd year'], ['Sample Student Two', 'C001', 'Coding Pass', 'New', 'BCA', '3rd year'], ['Sample Student Three', 'C002', 'Free demo', 'New', 'B.Tech CSE', '3rd year'],
    ['Sample Student Four', 'C002', 'Free demo', 'New', 'B.Tech ECE', '4th year'], ['Sample Student Five', 'C009', 'Coding Pass', 'Access given', 'B.Tech CSE', '4th year']]
    .map(function (s, i) {
      var c = colleges.filter(function (x) { return x.ID === s[1]; })[0];
      return { 'ID': 'S' + (i + 1), 'Time': day(-i) + 'T10:30:00', 'Name': s[0], 'Phone': '00000 0010' + i, 'Email': '', 'College': c.College + ', ' + c.Town, 'Sign-up code': c['Sign-up code'], 'Course': s[4], 'Year': s[5], 'Interest': s[2], 'Status': s[3], 'Agreed': 'Yes' };
    });
  return { colleges: colleges, updates: updates, students: students };
};
