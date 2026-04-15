function fix2(n) { if (n < 10) { return("0"+String(n)); } else { return(String(n)); }}
function appendelement(p,c) { p.appendChild(c); }
function A() { return arguments; }
function insertelement(p,e,c) {
	p.insertBefore(e, c);
	p.insertBefore(document.createTextNode(" "), c); }
function rA() {
	var myargs=Array();
	var mytx = "";
	if (arguments.length==1) {
		myargs.push(Array('0'));
		myargs.push(arguments[0]); }
	else {
		myargs.push(arguments[0]);
		myargs.push(arguments[1]); }
	for (var i=2; i<myargs[0].length; i++) { mytx = " - "+mytx; }
	if (myargs[0].length>1) { mytx += "["+myargs[0][myargs[0].length-1]+"]"; }
	if (typeof(myargs[1])=="object") { mytx += "\r\n";
		for (var i=0; i<myargs[1].length; i++) {
			myargs[0].push(i);
			mytx += rA(myargs[0],myargs[1][i]);
			myargs[0].pop(); }}
	else { mytx += " "+myargs[1]+"\r\n"; }
	return(mytx); }
function tA(start,ende,fixed,prefix) {
	var mA=Array();
	if (fixed) {
		for (var i=start; i<=ende; i++) {
			mA.push(prefix+fix2(i)); }}
	else {
		for (var i=start; i<=ende; i++) {
			mA.push(prefix+String(i)); }}
	return(mA); }
function createelement(myname,myattributes,mytextelement) {
	var mne = document.createElement(myname);
	for (var l=0; l<myattributes.length; l++) {
		if (myattributes[l][0]=="style" && mne.style.setAttribute) { mne.style.setAttribute("cssText",myattributes[l][1]); }
		else { if (myattributes[l][0]=="onclick" ) { mne.onclick=myattributes[l][1]; }
			else { if (myattributes[l][0]=="onchange" ) { mne.onchange=myattributes[l][1]; }
				else { mne.setAttribute(myattributes[l][0],myattributes[l][1]); }}}}
	if (mytextelement) {
		mne.appendChild(document.createTextNode(mytextelement)); }
	return(mne); }
function createattrib(myname,myvalue) {
	var na = document.createAttribute(myname);
	na.nodeValue = myvalue;
	return(na); }
function createoption(myvalue,mytext) {
	var no = createelement("option",A(A("value",myvalue)),mytext);
	return(no); }
function createselect(myid,myonchange,myvalues,mytexts) {
	var nm = createelement("select",A(A("id",myid),A("onchange",myonchange)));
	for (var i=0; i<myvalues.length; i++) { nm.appendChild(createoption(myvalues[i],mytexts[i])); }
	return(nm); }
function addnewtime(myid) {
	if (myid != "nt00") { document.getElementById(myid).style.visibility="hidden"; }
	var mid=fix2(myid.substr(2)*1);
	if (mid*1 > 1) { document.getElementById("dt"+mid).style.visibility="hidden"; }
	myid = fix2(mid*1+1);
	var nl = createelement("tr",A(A("id","time"+myid))," ");
	var nc = createelement("td",A(A("id","date"+myid))," ");
	var ns = createselect("dsel"+myid,function(e){adjustinputs(this.id);},A("1","6","2","3","4","5"),A(texts[19],texts[20],texts[21],texts[22],texts[23],texts[24]));
	nc.appendChild(ns);
	nc.appendChild(document.createTextNode(" Jahr "));
	ns = createselect("y"+myid,function(e){showresult();},
		A(fix2(String((new Date().getFullYear()-1)%100)),fix2(String(new Date().getFullYear()%100)),fix2(String((new Date().getFullYear()+1)%100))),
		A(String(new Date().getFullYear()-1),String(new Date().getFullYear()),String(new Date().getFullYear()+1)));
	nc.appendChild(ns);
	nc.appendChild(document.createTextNode(" "));
	nc.appendChild(createelement("span",A(A("id","nt"+myid),A("title",texts[44]),A("style","background-color:#c0ffc0;cursor:pointer;border:1px solid black;"),A("onclick",function(e){addnewtime(this.id);})),"+"));
	nc.appendChild(document.createTextNode(" "));
	if (myid != "01") {
		nc.appendChild(createelement("span",A(A("id","dt"+myid),A("title",texts[43]),A("style","text-align:center;display:inline-block;width:9px;background-color:#ffc0c0;cursor:pointer;border:1px solid black;"),A("onclick",function(e){deletetime(this.id);})),"-"));
		nc.appendChild(document.createTextNode(" ")); }
	nl.appendChild(nc);
	nl.appendChild(document.createTextNode(" "));
	nc = document.createElement("td");
	addnewamount(myid, "1", nc);
	nl.appendChild(nc);
	nl.appendChild(document.createTextNode(" "));
	document.getElementById("abgaben").childNodes[document.getElementById("abgaben").childNodes.length-1].appendChild(nl);
	document.getElementById("abgaben").childNodes[document.getElementById("abgaben").childNodes.length-1].appendChild(document.createTextNode(" "));
	showresult(); }
function addnewamount(myid) {
	if (myid.length!=2) {
		var nc = document.getElementById(myid).parentNode;
		var pf = myid.substr(2,2);
		document.getElementById(myid).style.visibility="hidden";
		var mid=myid.substr(4);
		if (mid*1 > 1) { document.getElementById("da"+pf+mid).style.visibility="hidden"; }
		myid = fix2((mid*1)+1);
		var ns = document.createElement("br");
		nc.appendChild(ns); }
	else {
		var pf=myid;
		myid="01";
		var nc = arguments[2]; }
	nc.appendChild(document.createTextNode(" "));
	var ns = createselect("t"+pf+myid,function(e){showresult();},A("+","-"),A(texts[27],texts[28]));
	nc.appendChild(ns);
	nc.appendChild(document.createTextNode(texts[26]));
	var ns = createelement("input",A(A("type","Text"),A("id","b"+pf+myid),A("size","11"),A("maxlength","12"),A("value","0.01"),A("onchange",function(e){checkamount(this.id);})));
	nc.appendChild(ns);
	nc.appendChild(document.createTextNode(texts[25]));
	if (arguments.length > 1) {
		ns = steuerliste(pf,myid,arguments[1]); }
	else {
		ns = steuerliste(pf,myid); }
	nc.appendChild(ns);
	nc.appendChild(document.createTextNode(" "));
	nc.appendChild(createelement("span",A(A("id","na"+pf+myid),A("title",texts[46]),A("style","background-color:#c0ffc0;cursor:pointer;border:1px solid black;"),A("onclick",function(e){addnewamount(this.id);})),"+"));
	nc.appendChild(document.createTextNode(" "));
	if (myid!="01") {
		nc.appendChild(createelement("span",A(A("id","da"+pf+myid),A("title",texts[45]),A("style","text-align:center;display:inline-block;width:9px;background-color:#ffc0c0;cursor:pointer;border:1px solid black;"),A("onclick",function(e){deleteamount(this.id);})),"-"));
		nc.appendChild(document.createTextNode(" "));
		showresult(); }}
function steuerliste(myid,rw) {
	var ns = createselect("a"+myid+rw,function(e){showresult();},A(),A());
	ns.setAttribute("title",texts[29]);
	if (arguments.length > 2) {
		for (var i=0; i<taxs.length; i+=4) {
			if ((taxs[i+1]*1) & stv[(arguments[2]*1)]) {
				ns.appendChild(createoption(taxs[i],taxs[i+3])); }}}
	else {
		for (var i=0; i<taxs.length; i+=4) {
		ns.appendChild(createoption(taxs[i],taxs[i+3])); }}
	return(ns); }
function checkamount(myid) {
	var ns = document.getElementById(myid);
	ns.value = ns.value.replace(/,/,".");
	if (isNaN(ns.value)) { ns.value = "0"; }
	else {
		if (ns.value > 999999999.99) { ns.value = "999999999.99"; }
		if (ns.value < 0) { ns.value = "0"; }}
	ns.value = String(Math.floor(ns.value*100+.5)/100);
	showresult(); }
function deletetime(myid) {
	var mid=fix2((myid.substr(2)*1)-1);
	if (mid*1 > 1) { document.getElementById("dt"+mid).style.visibility="visible"; }
	if (mid*1 > 0) { document.getElementById("nt"+mid).style.visibility="visible"; }
	var tn = document.getElementById("nt"+myid.substr(2)).parentNode.parentNode;
	tn.parentNode.removeChild(tn.nextSibling);
	tn.parentNode.removeChild(tn);
	showresult(); }
function deleteamount(myid) {
	var mid=fix2((myid.substr(4)*1)-1);
	var pf=myid.substr(2,2);
	if (mid*1 > 1) { document.getElementById("da"+pf+mid).style.visibility="visible"; }
	document.getElementById("na"+pf+mid).style.visibility="visible";
	var tn = document.getElementById(myid).parentNode;
	for (var i=1; i<=12; i++) { tn.removeChild(tn.lastChild); }
	showresult(); }
function adjustinputs(myid) {
	var myvalue = document.getElementById(myid).value;
	var mid = myid.substr(4);
	myid = "date"+mid;
	while ((document.getElementById("y"+mid).nextSibling.nextSibling.attributes == null) || (document.getElementById("y"+mid).nextSibling.nextSibling.getAttribute("id") != "nt"+mid)) {
		document.getElementById("y"+mid).parentNode.removeChild(document.getElementById("y"+mid).nextSibling.nextSibling);
		document.getElementById("y"+mid).parentNode.removeChild(document.getElementById("y"+mid).nextSibling.nextSibling); }
	switch (myvalue) {
		case "2":
		case "4":
			var ne = createselect("f"+mid,function(e){showresult();},tA(1,12,true,""),months);
			insertelement(document.getElementById(myid),ne,document.getElementById("nt"+mid));
			if (myvalue=="4") {
				ne = createselect("s"+mid,function(e){showresult();},tA(1,31,true,""),tA(1,31,false,""));
				insertelement(document.getElementById(myid),ne,document.getElementById("nt"+mid)); }
			break;
		case "3":
			var ne = createselect("f"+mid,function(e){showresult();},A("01/03","04/06","07/09","10/12"),A(texts[14],texts[15],texts[16],texts[17]));
			insertelement(document.getElementById(myid),ne,document.getElementById("nt"+mid));
			break;
		case "5":
			var ne = createselect("f"+mid,function(e){presm(this.id);},tA(1,11,true,""),lmons);
			insertelement(document.getElementById(myid),ne,document.getElementById("nt"+mid));
			ne = createselect("s"+mid,function(e){preem(this.id);},tA(2,12,true,"/"),hmons);
			insertelement(document.getElementById(myid),ne,document.getElementById("nt"+mid));
			break;
		case "6":
			insertelement(document.getElementById(myid),document.createTextNode("Fix 01-12"),document.getElementById("nt"+mid));
			break; }
	showresult(); }
function presm(myid) {
	var pf = myid.substr(1);
	if (document.getElementById("s"+pf).selectedIndex<document.getElementById("f"+pf).selectedIndex) {
			document.getElementById("s"+pf).selectedIndex=document.getElementById("f"+pf).selectedIndex; }
	showresult(); }
function preem(myid) {
	var pf = myid.substr(1);
	if (document.getElementById("f"+pf).selectedIndex>document.getElementById("s"+pf).selectedIndex) {
		document.getElementById("f"+pf).selectedIndex=document.getElementById("s"+pf).selectedIndex; }
	showresult(); }
function showresult() {
	var Result="";
	var nl = document.createElement("span",A(A("style","margin:4px;line-height:150%;")));
	var zeiten=Math.floor((document.getElementById("abgaben").childNodes[document.getElementById("abgaben").childNodes.length-1].childNodes.length-1)/2);
	var hge = false;
	for (var i=1; i<=zeiten; i++) {
		var pf = fix2(i);
		Result=Result+document.getElementById("y"+pf).value;
		if (i%2!=0) { var nt=createelement("span",A(A("style","padding:5px 3px 5px 3px;background-color:powderblue;")),document.getElementById("y"+pf).value); }
		else { var nt=createelement("span",A(A("style","padding:5px 3px 5px 3px;background-color:aliceblue;")),document.getElementById("y"+pf).value); }
		switch (document.getElementById("dsel"+pf).value) {
			case "1": break;
			case "6":
				Result+="01/12";
				nt.appendChild(document.createTextNode("01/12"));
				break;
			default:
				Result+=document.getElementById("f"+pf).value;
				nt.appendChild(document.createTextNode(document.getElementById("f"+pf).value)); }
		switch (document.getElementById("dsel"+pf).value) {
			case "4":
			case "5":
				Result+=document.getElementById("s"+pf).value;
				nt.appendChild(document.createTextNode(document.getElementById("s"+pf).value)); }
		var Abgaben = Math.floor(((document.getElementById("na"+pf+"01").parentNode.childNodes.length-9)/12)+1);
		var azaw = document.getElementById("dsel"+pf).value;
		for (var j=1; j<=Abgaben; j++) {
			var mid = fix2(j);
			var abaw = 0 + (document.getElementById("t"+pf+mid).value == "-" ? 2 : 0 ) + (Math.floor(document.getElementById("b"+pf+mid).value*100+0.5) == 0 ? 1 : 0 );
			var aaaw = document.getElementById("a"+pf+mid).value;
			var isda = false;
			document.getElementById("a"+pf+mid).style.backgroundColor = '#ffffff';
			while ((document.getElementById("a"+pf+mid).childNodes.length > 0)) {
				document.getElementById("a"+pf+mid).removeChild(document.getElementById("a"+pf+mid).firstChild); }
			for (var abgbn=0; abgbn<taxs.length; abgbn+=4) {
				if ((abaw & (taxs[abgbn+2]*1)) == abaw) {
					if ((taxs[abgbn+1]*1) & stv[(azaw*1)]) {
						document.getElementById("a"+pf+mid).appendChild(createoption(taxs[abgbn],taxs[abgbn+3]));
						if (taxs[abgbn] == aaaw) {
							isda = true; }}}}
			if (isda) {
				document.getElementById("a"+pf+mid).value = aaaw; }
			else {
				if (document.getElementById("a"+pf+mid).childNodes.length > 0) {
					document.getElementById("a"+pf+mid).value = document.getElementById("a"+pf+mid).firstChild.value; }
				else {
					document.getElementById("a"+pf+mid).appendChild(createoption("ZZZ",texts[30]));
					document.getElementById("a"+pf+mid).style.backgroundColor = '#ffc0c0';
					document.getElementById("a"+pf+mid).value = "ZZZ";
					hge = true; }}}
		for (var j=1; j<=Abgaben; j++) {
			mid = fix2(j);
			Result+=document.getElementById("t"+pf+mid).value+String(Math.floor(document.getElementById("b"+pf+mid).value*100+0.5))+document.getElementById("a"+pf+mid).value;
			appendelement(nt,createelement("span",A(A("style","background-color:aquamarine;")),document.getElementById("t"+pf+mid).value));
			appendelement(nt,createelement("span",A(A("style","background-color:pink;")),String(Math.floor(document.getElementById("b"+pf+mid).value*100+0.5))));
			appendelement(nt,createelement("span",A(A("style","background-color:papayawhip;")),document.getElementById("a"+pf+mid).value));
			appendelement(nt,document.createTextNode(" "));  }
		nl.appendChild(nt); }
	if (!hge) {
		document.einlesen.result.value=Result.substr(0,140);
		document.steuer.used.value=Result.length;
		document.steuer.rest.value=140-Result.length;
		if (Result.length>140) { document.getElementById("sms").style.visibility="visible"; } else { document.getElementById("sms").style.visibility="hidden"; }
		document.getElementById("displayresult").replaceChild(nl,document.getElementById("displayresult").firstChild);
		document.auflosung.rar.value=rA(testline(document.einlesen.result.value)); }
	else {
		document.einlesen.result.value="";
		document.steuer.used.value=0;
		document.steuer.rest.value=140;
		document.getElementById("sms").style.visibility="hidden";
		document.getElementById("displayresult").replaceChild(document.createElement("span",A(A("style","margin:4px;"))),document.getElementById("displayresult").firstChild);
		document.auflosung.rar.value=""; }}
function testline(line) {
	if (arguments.length > 1) { var docom = false; }
	else { var docom = true; }
	var suche = /^(\d{2}(\d{2}(\/?\d{2})?)?([\-\+](0|([1-9]([0-9]{0,10})?))[A-Z]{1,3})+)+$/;
	if (suche.test(line)&&line.length<=140) {
		var ergebnis=Array();
		suche = /[\d\/]+([\-\+][\d]+[A-Z]+)+/;
		while (line.length > 0) {
			var teil = suche.exec(line);
			ergebnis.push(teil[0]);
			line=line.substr(teil[0].length); }
		for (var i=0; i<ergebnis.length; i++) {
			suche = /^[\d\/]+/;
			var yy = suche.exec(ergebnis[i]);
			ergebnis[i]=ergebnis[i].substr(yy[0].length);
			if (docom) {
				var erlt = texts[42];
				if (!isNaN(yy[0])) {
					if (yy[0]*1 >= 10000) { erlt += texts[41]+yy[0].substr(4,2)+". "+months[yy[0].substr(2,2)-1]+" 20"+yy[0].substr(0,2); }
					else {	if (yy[0]*1 >= 100) { erlt += months[yy[0].substr(2,2)-1]+" 20"+yy[0].substr(0,2); }
							else { erlt += texts[40]+yy[0]; }}}
				else {	if (yy[0].substr(2,5) == "01/12") { erlt += texts[40]+yy[0].substr(0,2); }
						else {	if (yy[0].substr(2,5) == "01/03") { erlt += texts[39]+yy[0].substr(0,2); }
								else {	if (yy[0].substr(2,5) == "04/06") { erlt += texts[38]+yy[0].substr(0,2); }
										else {	if (yy[0].substr(2,5) == "07/09") { erlt += texts[37]+yy[0].substr(0,2); }
												else {	if (yy[0].substr(2,5) == "10/12") { erlt += texts[36]+yy[0].substr(0,2); }
														else { erlt += texts[34]+months[yy[0].substr(2,2)-1]+texts[35]+months[yy[0].substr(5,2)-1]+" 20"+yy[0].substr(0,2); }}}}}}
				erlt += ")";
				yy=Array(yy[0]+erlt); }
			else { yy=Array(yy[0]); }
			var teil=Array();
			suche = /([\-\+])([\d]+)([A-Z]+)/;
			while (ergebnis[i].length > 0) {
				var aa = suche.exec(ergebnis[i]);
				ergebnis[i]=ergebnis[i].substr(aa[0].length);
				aa.shift();
				if (docom) {
					if (aa[0] == "-") { aa[0] += texts[32]; }
					else { aa[0] += texts[33]; }
					aa[1] += " ("+String(aa[1]/100)+" EUR)"; 
					for (var j=0; j<taxs.length; j=j+4) {
						if (taxs[j] == aa[2]) {
							aa[2] += " ("+taxs[j+3]+")";
							break; }}}
				yy.push(aa); }
			ergebnis[i]=yy; }}
	else { ergebnis = texts[31]; }
	return(ergebnis); }
function fillline(line) {
	line=testline(line,"nocom");
	if (typeof(line)!="string") {
		var zeiten=Math.floor((document.getElementById("abgaben").childNodes[document.getElementById("abgaben").childNodes.length-1].childNodes.length-1)/2);
		for (var i=zeiten; i>0; i--) { deletetime("dt"+fix2(i)); }
		for (var i=0; i<line.length; i++) {
			addnewtime("nt"+fix2(i));
			switch (line[i][0].length) {
				case 4:
					document.getElementById("dsel"+fix2(i+1)).value=2;
					adjustinputs("dsel"+fix2(i+1));
					document.getElementById("f"+fix2(i+1)).value=line[i][0].substr(2,2);
					break;
				case 6:
					document.getElementById("dsel"+fix2(i+1)).value=4;
					adjustinputs("dsel"+fix2(i+1));
					document.getElementById("f"+fix2(i+1)).value=line[i][0].substr(2,2);
					document.getElementById("s"+fix2(i+1)).value=line[i][0].substr(4,2);
					break;
				case 7:
					if ((((line[i][0].substr(2,2)*1)-1)%3==0)&&(line[i][0].substr(2,2)*1+2==line[i][0].substr(5,2)*1)) { document.getElementById("dsel"+fix2(i+1)).value=3; }
					else {
						if ((line[i][0].substr(2,2)=="01")&&(line[i][0].substr(5,2)=="12")) { document.getElementById("dsel"+fix2(i+1)).value=6; }
						else { document.getElementById("dsel"+fix2(i+1)).value=5; }}
					adjustinputs("dsel"+fix2(i+1));
					if ((((line[i][0].substr(2,2)*1)-1)%3==0)&&(line[i][0].substr(2,2)*1+2==line[i][0].substr(5,2)*1)) { document.getElementById("f"+fix2(i+1)).value=line[i][0].substr(2,5); }
					else {
						if (!((line[i][0].substr(2,2)=="01")&&(line[i][0].substr(5,2)=="12"))) {
							document.getElementById("f"+fix2(i+1)).value=line[i][0].substr(2,2);
							document.getElementById("s"+fix2(i+1)).value=line[i][0].substr(4,3); }}
					break; }
			document.getElementById("y"+fix2(i+1)).value=line[i][0].substr(0,2);
			document.getElementById("t"+fix2(i+1)+"01").value=line[i][1][0];
			document.getElementById("b"+fix2(i+1)+"01").value=(line[i][1][1])/100;
			document.getElementById("a"+fix2(i+1)+"01").value=line[i][1][2];
			for (var j=2; j<line[i].length; j++) {
				addnewamount("na"+fix2(i+1)+fix2(j-1));
				document.getElementById("t"+fix2(i+1)+fix2(j)).value=line[i][j][0];
				document.getElementById("b"+fix2(i+1)+fix2(j)).value=(line[i][j][1])/100;
				document.getElementById("a"+fix2(i+1)+fix2(j)).value=line[i][j][2]; }}
		showresult(); }
	else { alert(line); }}
function firstload() {
	gloaaa();
	document.einlesen.result.value=fix2(String(new Date().getFullYear()%100))+fix2(String(new Date().getMonth()+1))+"+234560L+123456DB+76500DZ"+String((new Date().getFullYear()-1)%100)+"01/12+67890L+43200DB+7543DZ";
	fillline(document.einlesen.result.value); }
function gloaaa() {
	var lal = "";
	for (var i=0; i<14; i++) {
		lal += texts[i]; }
	lal += "_____|_______________________________________|__________|______|_____|_____|\r\n";
	lal += "     |                                       |          |      |     |     |";
	for (var i=0; i<taxs.length; i+=4) {
		var temptax=taxs[i+1];
	while (temptax>0){
		var taxAtI=0;
		if(temptax>=32){
						taxAtI=32;
						temptax=temptax-taxAtI;
						
		} else if (temptax>=16){
						taxAtI=16;
						temptax=temptax-taxAtI;
						if ((temptax>=2) & (temptax<4)){taxAtI=2;
										temptax=temptax-2+16;}
		} else if (temptax>=8){
						taxAtI=8;
						temptax=temptax-taxAtI;
						if ((temptax>=2) & (temptax!=4)){taxAtI=2;
										temptax=temptax-2+8;}
						else if (temptax==4){
										taxAtI=4;
										temptax=temptax-4+8;
						}
		} else if (temptax>=4){
						taxAtI=4;
						temptax=temptax-taxAtI;
						if (temptax>=2){taxAtI=2;
										temptax=temptax-2+4;}
		} else if (temptax>=2){
						taxAtI=2;
						temptax=temptax-taxAtI;
		} else {
						taxAtI=1;
						temptax=temptax-taxAtI;
		} 
		
		var cc = taxs[i]+"     ";
		cc = cc.substr(0,5)+"|";
		cc += taxs[i+3]+"                                    ";
		cc = cc.substr(0,45)+"|";
		switch(taxAtI){
			case 1:
				cc +="JJJJ"+"          ";
				cc = cc.substr(0,56)+"|";
				break;
			case 2:
				cc +="MM/JJJJ"+"          ";
				cc = cc.substr(0,56)+"|";
				break;
			case 4:
				cc +="MMMM/JJJJ"+"          ";
				cc = cc.substr(0,56)+"|";
				break;
			case 8:
				cc +="01-12/JJJJ"+"          ";
				cc = cc.substr(0,56)+"|";
				break;
			case 16:
				cc +="KVJ"+"          ";
				cc = cc.substr(0,56)+"|";
				break;
			case 32:
				cc +="TT.MM.JJJJ"+"          ";
				cc = cc.substr(0,56)+"|";
				break;
			default:
				cc +="          ";
				}
			if(taxs[i+2]=="0"){
				cc +="   N  |  N  |  J  |";}
			else{
			
					for (var j=1; j<4; j++) {
						if ((taxs[i+2]*1) & j ) {
								if(j==1){cc += "   J  |";}
								else {cc += "  J  |";}
						 }
						else { if(j==1){cc += "   N  |";}
								else {cc += "  N  |";} }}
			}
		
		lal += "\r\n"+cc; 
		
			}
		}
	document.getElementById("laaa").value = lal; }