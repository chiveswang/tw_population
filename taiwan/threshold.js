// The map's original "> 65" column starts at 66. The final CSV age is 100+.
var minimumAge = 66;
var selectedAgeRow;

function thresholdCount(row) {
    return Number(minimumAge === 66 ? row[10] : row[11]);
}

function ageSummary(row) {
    var count = thresholdCount(row);
    var percent = Number(row[5]) ? (100 * count / row[5]).toFixed(2) : '0.00';
    return '<th>' + minimumAge + ' 歲以上</th><td>' + count + ' 人（' + percent + '%）</td>';
}

// July 2015 has no village codes in the single-year file. Reconcile both
// spellings of 台 and the split Kaohsiung registry offices before matching.
function ageKey(area, village) {
    return area.replace(/臺/g, '台').replace(/\s/g, '')
        .replace(/^高雄市(三民|鳳山)[一二]$/, '高雄市$1區') + '/' + village;
}

function cumulativeCounts(csv, profiles) {
    var ids = new Map();
    Object.keys(profiles).forEach(function (id) {
        var row = profiles[id];
        ids.set(ageKey(row[2], row[3]), id);
    });
    var result = new Map();
    // The unquoted snapshot has seven identifying and total fields followed
    // by 101 male/female pairs. Sum backwards once for all possible cutoffs.
    csv.trim().split(/\r?\n/).slice(1).forEach(function (line) {
        var fields = line.split(',');
        var id = ids.get(ageKey(fields[1], fields[2]));
        if (!id || result.has(id) || fields[0] !== '10407' || fields.length !== 209) {
            throw new Error('村里分齡資料格式不符');
        }
        var counts = new Uint32Array(101);
        var men = 0, women = 0;
        for (var age = 100; age >= 0; age--) {
            var male = fields[7 + age * 2], female = fields[8 + age * 2];
            if (!/^\d+$/.test(male) || !/^\d+$/.test(female)) {
                throw new Error('分齡人數格式不符');
            }
            men += Number(male);
            women += Number(female);
            counts[age] = men + women;
        }
        var row = profiles[id];
        if (row[0] !== '2015-07' || men !== Number(row[6]) || women !== Number(row[7]) ||
            counts[0] !== Number(row[5]) || counts[66] !== Number(row[10])) {
            throw new Error('村里人口統計不符');
        }
        result.set(id, counts);
    });
    if (result.size !== Object.keys(profiles).length) {
        throw new Error('村里分齡資料不完整');
    }
    return result;
}

$(function () {
    var data;
    var revision = 0;
    var status = $('#ageStatus');

    async function apply(age) {
        var request = ++revision;
        status.empty();
        if (age !== 66) {
            status.text('正在載入分齡資料…');
            if (!data) {
                data = fetch('https://raw.githubusercontent.com/kiang/tw_population/master/docs/population/2015/07/data10407M030.csv')
                    .then(function (response) {
                        if (!response.ok) {
                            throw new Error(response.statusText);
                        }
                        return response.text();
                    }).then(function (csv) { return cumulativeCounts(csv, cunliData); });
            }
            var counts;
            try {
                counts = await data;
            } catch (error) {
                data = null;
                if (request === revision) {
                    status.text('無法取得相符的分齡資料，已保留原設定。請重新套用。');
                }
                return;
            }
            if (request !== revision) {
                return;
            }
            // Append the selected count so the original age bands stay intact.
            counts.forEach(function (values, id) {
                cunliData[id][11] = values[age];
            });
        }
        minimumAge = age;
        refreshPopulation();
        $('#ageLegend').text(age + ' 歲以上人口比例');
        $('#content').text('在地圖上滑動或點選以顯示數據').addClass('text-muted');
        if ($('#ageSummary').length) {
            $('#ageSummary').html(ageSummary(selectedAgeRow()));
        }
        status.text('已套用 ' + age + ' 歲以上的人口統計。');
    }

    $('#ageForm').on('submit', function (event) {
        event.preventDefault();
        if (this.checkValidity()) {
            apply($('#age')[0].valueAsNumber);
        }
    }).on('reset', function () {
        apply(66);
    });
});
