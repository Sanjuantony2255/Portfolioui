$(document).ready(function () {

    function setMenu(open) {
        $('#menu').toggleClass('fa-times', open).attr('aria-expanded', open);
        $('.navbar').toggleClass('nav-toggle', open);
    }

    $('#menu').on('click', function () {
        setMenu(!$('.navbar').hasClass('nav-toggle'));
    }).on('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setMenu(!$('.navbar').hasClass('nav-toggle'));
        }
    });

    // In-page scrolling itself is native (CSS scroll-behavior + scroll-padding-top)
    $('.navbar a').on('click', function () {
        setMenu(false);
    });

    function handleScroll() {
        setMenu(false);

        if (window.scrollY > 60) {
            document.querySelector('#scroll-top').classList.add('active');
        } else {
            document.querySelector('#scroll-top').classList.remove('active');
        }

        // scroll spy
        $('section[id]').each(function () {
            let height = $(this).outerHeight();
            let offset = $(this).offset().top - 200;
            let top = $(window).scrollTop();
            let id = $(this).attr('id');

            if (top >= offset && top < offset + height) {
                $('.navbar ul li a').removeClass('active');
                $('.navbar').find(`[href="#${id}"]`).addClass('active');
            }
        });
    }

    $(window).on('scroll', handleScroll);
    handleScroll();

    // Touch screens have no hover: tap a project card to open / close its details
    $('.work .box').on('click', function (e) {
        if ($(e.target).closest('a').length || !window.matchMedia('(hover: none)').matches) return;
        $('.work .box').not(this).removeClass('open');
        $(this).toggleClass('open');
    });

    // Project filtering logic
    $('.filter-btn').click(function () {
        $(this).addClass('active').siblings().removeClass('active');
        let filter = $(this).attr('data-filter');

        if (filter === 'all') {
            $('.work .box').removeClass('hidden');
        } else {
            $('.work .box').each(function () {
                if ($(this).attr('data-category') === filter) {
                    $(this).removeClass('hidden');
                } else {
                    $(this).addClass('hidden');
                }
            });
        }
        // The cards moved: let ScrollReveal measure them again
        window.dispatchEvent(new Event('resize'));
    });

    // <!-- emailjs to mail contact form data -->
    $("#contact-form").submit(function (event) {
        emailjs.init("user_TTDmetQLYgWCLzHTDgqxm");

        emailjs.sendForm('contact_service', 'template_contact', '#contact-form')
            .then(function (response) {
                console.log('SUCCESS!', response.status, response.text);
                document.getElementById("contact-form").reset();
                alert("Form Submitted Successfully");
            }, function (error) {
                console.log('FAILED...', error);
                alert("Form Submission Failed! Try Again");
            });
        event.preventDefault();
    });
    // <!-- emailjs to mail contact form data -->

});

document.addEventListener('visibilitychange',
    function () {
        if (document.visibilityState === "visible") {
            document.title = "Sanju Antony | MCA";
            $("#favicon").attr("href", "assets/images/favicon-64.png");
        }
        else {
            document.title = "Portfolio | Sanju Antony";
            $("#favicon").attr("href", "assets/images/favicon-64.png");
        }
    });


// <!-- typed js effect starts -->
var typed = new Typed(".typing-text", {
    strings: ["Software Test Engineer", "QA Engineer", "Frontend Developer", "Backend Developer", "Web Designer", "Full Stack Developer"],
    loop: true,
    typeSpeed: 60,
    backSpeed: 30,
    backDelay: 500,
});
// <!-- typed js effect ends -->



// <!-- tilt js effect starts -->
VanillaTilt.init(document.querySelectorAll(".tilt"), {
    max: 15,
});
// <!-- tilt js effect ends -->


// pre loader start
// function loader() {
//     document.querySelector('.loader-container').classList.add('fade-out');
// }
// function fadeOut() {
//     setInterval(loader, 500);
// }
// window.onload = fadeOut;
// pre loader end

// disable developer mode
document.onkeydown = function (e) {
    if (e.keyCode == 123) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'I'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'C'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'J'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.keyCode == 'U'.charCodeAt(0)) {
        return false;
    }
}

// // Start of Tawk.to Live Chat
// var Tawk_API = Tawk_API || {}, Tawk_LoadStart = new Date();
// (function () {
//     var s1 = document.createElement("script"), s0 = document.getElementsByTagName("script")[0];
//     s1.async = true;
//     s1.src = 'https://embed.tawk.to/60df10bf7f4b000ac03ab6a8/1f9jlirg6';
//     s1.charset = 'UTF-8';
//     s1.setAttribute('crossorigin', '*');
//     s0.parentNode.insertBefore(s1, s0);
// })();
// // End of Tawk.to Live Chat


/* ===== SCROLL REVEAL ANIMATION ===== */
const srtop = ScrollReveal({
    origin: 'top',
    distance: '80px',
    duration: 1000,
    reset: false
});

/* SCROLL HOME */
srtop.reveal('.home .content h3', { delay: 200 });
srtop.reveal('.home .content p', { delay: 200 });
srtop.reveal('.home .content .btn', { delay: 200 });

srtop.reveal('.home .image', { delay: 400 });
srtop.reveal('.home .linkedin', { interval: 600 });
srtop.reveal('.home .github', { interval: 800 });
srtop.reveal('.home .twitter', { interval: 1000 });
srtop.reveal('.home .telegram', { interval: 600 });
srtop.reveal('.home .instagram', { interval: 600 });
srtop.reveal('.home .dev', { interval: 600 });

/* SCROLL ABOUT */
srtop.reveal('.about .content h3', { delay: 200 });
srtop.reveal('.about .content .tag', { delay: 200 });
srtop.reveal('.about .content p', { delay: 200 });
srtop.reveal('.about .content .box-container', { delay: 200 });
srtop.reveal('.about .content .resumebtn', { delay: 200 });


/* SCROLL SKILLS */
srtop.reveal('.skills .container', { interval: 200 });
srtop.reveal('.skills .container .bar', { delay: 400 });

/* SCROLL EDUCATION */
// No interval on card lists: ScrollReveal shows an interval sequence strictly in order, so one
// card that is scrolled past quickly or filtered out keeps every later card invisible
srtop.reveal('.education .box');

/* SCROLL PROJECTS */
srtop.reveal('.work .box');

/* SCROLL EXPERIENCE */
srtop.reveal('.experience .timeline', { delay: 400 });
srtop.reveal('.experience .timeline .container', { interval: 400 });

/* SCROLL CERTIFICATIONS */
srtop.reveal('.certifications .box');

/* SCROLL CONTACT */
srtop.reveal('.contact .container', { delay: 400 });
srtop.reveal('.contact .container .form-group', { delay: 400 });

/* Images change the layout as they load (certificates have no fixed height), which leaves
   ScrollReveal's measured positions stale and the last cards stuck invisible. Re-measure. */
(function () {
    let pending = null;
    function remeasure() {
        clearTimeout(pending);
        pending = setTimeout(function () {
            window.dispatchEvent(new Event('resize'));
        }, 150);
    }
    document.querySelectorAll('img').forEach(function (img) {
        if (!img.complete) {
            img.addEventListener('load', remeasure, { once: true });
        }
    });
})();
